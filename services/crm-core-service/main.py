# services/crm-core-service/main.py
# VERSIONE AGGIORNATA POST-REFACTORING VERSIONE 2.0 (EVO BI)

import os
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request, status
from app.dependencies import get_current_user, get_actor_context
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr

STUB_MODE = os.getenv("STUB_MODE", "false").lower() == "true"

# Importiamo i modelli necessari
if not STUB_MODE:
    from prisma import Prisma
    from prisma.models import User, Contact
    from prisma.errors import UniqueViolationError
else:  # pragma: no cover - stub mode evita Prisma
    Prisma = None  # type: ignore
    User = None  # type: ignore
    Contact = None  # type: ignore
    UniqueViolationError = Exception  # type: ignore

# --- Configurazione ---
app = FastAPI(title="Nexus CRM Core API - v3.2 (Soft-Delete Ready)")
prisma = Prisma(auto_register=True) if not STUB_MODE and Prisma is not None else None
app.state.prisma = prisma
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Stub routers for mock mode
if STUB_MODE:
    from app.routers.stub_analytics import router as stub_analytics_router
    from app.routers.stub_crm import router as stub_crm_router

    app.include_router(stub_crm_router)
    app.include_router(stub_analytics_router)
else:
    from app.routers.contact_membership import router as contact_membership_router
    from app.routers.contacts_archive import router as contacts_archive_router
    from app.routers.permissions import router as permissions_router
    from app.routers.pipeline_api import router as pipeline_router
    from app.routers.pipeline_rules import router as pipeline_rules_router

    app.include_router(pipeline_router, dependencies=[Depends(get_current_user)])
    app.include_router(pipeline_rules_router, dependencies=[Depends(get_current_user)])
    app.include_router(contact_membership_router, dependencies=[Depends(get_current_user)])
    app.include_router(contacts_archive_router, dependencies=[Depends(get_current_user)])
    app.include_router(permissions_router, dependencies=[Depends(get_current_user)])

# --- Configurazione Sicurezza (JWT) ---
SECRET_KEY = "la-tua-chiave-segreta-super-difficile"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


# --- Eventi di avvio e spegnimento dell'app ---
if not STUB_MODE:

    @app.on_event("startup")
    async def startup():
        await prisma.connect()

    @app.on_event("shutdown")
    async def shutdown():
        if prisma.is_connected():
            await prisma.disconnect()

# --- Modelli di Dati (Pydantic) ---

class UserOut(BaseModel):
    id: str
    email: EmailStr
    role: str

class UserCreate(BaseModel):
    email: EmailStr
    password: str

class ContactBase(BaseModel):
    firstName: str
    lastName: str
    email: EmailStr
    phone: str | None = None
    company: str | None = None

class ContactCreate(ContactBase):
    pass

class ContactUpdate(ContactBase):
    pass

class ContactOut(ContactBase):
    id: str
    ownerId: str

# --- Funzioni di Utilità e Sicurezza ---
def hash_password(password: str):
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str):
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(request: Request, token: Annotated[str, Depends(oauth2_scheme)]) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    
    user = await User.prisma().find_unique(where={"email": email, "deletedAt": None}) # Aggiunto controllo soft-delete
    if user is None:
        raise credentials_exception
    request.state.user = user
    return user


# --- Endpoint API ---

@app.get("/", tags=["Status"])
def read_root():
    return {"status": "Nexus CRM Core Service v3.2 is running"}

# --- Autenticazione ---
@app.post("/auth/register", status_code=status.HTTP_201_CREATED, response_model=UserOut, tags=["Authentication"])
async def register_user(user_data: UserCreate):
    existing_user = await User.prisma().find_unique(where={"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Un utente con questa email esiste già.")
    hashed_password = hash_password(user_data.password)
    new_user = await User.prisma().create(data={"email": user_data.email, "password": hashed_password})
    return new_user

@app.post("/auth/login", tags=["Authentication"])
async def login_for_access_token(form_data: Annotated[OAuth2PasswordRequestForm, Depends()]):
    user = await User.prisma().find_first(where={"email": form_data.username, "deletedAt": None}) # Aggiunto controllo soft-delete
    if not user or not verify_password(form_data.password, user.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email o password non corretti", headers={"WWW-Authenticate": "Bearer"})
    access_token = create_access_token(data={"sub": user.email, "role": user.role})
    return {"access_token": access_token, "token_type": "bearer", "role": user.role}

@app.get("/users/me", response_model=UserOut, tags=["Users"])
async def read_users_me(current_user: Annotated[User, Depends(get_current_user)]):
    return current_user

# --- API CRUD CON LOGICA SOFT-DELETE PER I CONTATTI ---

@app.post("/contacts", response_model=ContactOut, tags=["Contacts"], status_code=status.HTTP_201_CREATED)
async def create_contact(contact_data: ContactCreate, current_user: Annotated[User, Depends(get_current_user)]):
    try:
        new_contact = await Contact.prisma().create(
            data={**contact_data.dict(), "ownerId": current_user.id}
        )
        return new_contact
    except UniqueViolationError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Un contatto con l'email '{contact_data.email}' esiste già.")

@app.get("/contacts", response_model=list[ContactOut], tags=["Contacts"])
async def get_my_contacts(current_user: Annotated[User, Depends(get_current_user)]):
    """Restituisce la lista dei contatti ATTIVI che appartengono all'utente autenticato."""
    return await Contact.prisma().find_many(where={"ownerId": current_user.id, "deletedAt": None})

@app.get("/contacts/{contact_id}", response_model=ContactOut, tags=["Contacts"])
async def get_contact_by_id(contact_id: str, current_user: Annotated[User, Depends(get_current_user)]):
    """Restituisce un singolo contatto ATTIVO per ID, solo se appartiene all'utente."""
    contact = await Contact.prisma().find_first(where={"id": contact_id, "ownerId": current_user.id, "deletedAt": None})
    if contact is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contatto non trovato o non autorizzato.")
    return contact

@app.put("/contacts/{contact_id}", response_model=ContactOut, tags=["Contacts"])
async def update_contact(contact_id: str, contact_data: ContactUpdate, current_user: Annotated[User, Depends(get_current_user)]):
    """Aggiorna un contatto ATTIVO, solo se appartiene all'utente."""
    contact_to_update = await Contact.prisma().find_first(
        where={"id": contact_id, "ownerId": current_user.id, "deletedAt": None}
    )
    if not contact_to_update:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contatto non trovato o non autorizzato.")
    try:
        updated_contact = await Contact.prisma().update(
            where={"id": contact_id},
            data=contact_data.dict()
        )
        return updated_contact
    except UniqueViolationError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Un altro contatto con l'email '{contact_data.email}' esiste già.")

# +++ NUOVA LOGICA PER DELETE (SOFT-DELETE) +++
@app.delete("/contacts/{contact_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["Contacts"])
async def delete_contact(contact_id: str, current_user: Annotated[User, Depends(get_current_user)]):
    """Archivia un contatto (soft-delete), solo se appartiene all'utente."""
    contact_to_delete = await Contact.prisma().find_first(
        where={"id": contact_id, "ownerId": current_user.id, "deletedAt": None}
    )
    if not contact_to_delete:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contatto non trovato o non autorizzato.")

    # Invece di cancellare, impostiamo il campo deletedAt
    await Contact.prisma().update(
        where={"id": contact_id},
        data={"deletedAt": datetime.now(timezone.utc)}
    )
    return None