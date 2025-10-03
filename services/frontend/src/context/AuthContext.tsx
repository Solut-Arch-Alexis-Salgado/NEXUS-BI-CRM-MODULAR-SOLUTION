import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { PropsWithChildren } from 'react';
import type { Territory, TerritoryFilter, User, UserRole } from '../types';
import { Api, setApiUserRole } from '../lib';
import type { PermissionFlags } from '../lib';
import { canArchive, canTransition } from './permissions';

const isSuperUser = (role: UserRole) => role === 'BACKOFFICE' || role === 'CEO';

type NormalizedPermissions = {
  canArchive: boolean;
  canTransition: boolean;
};

const normalizePermissionFlags = (flags?: PermissionFlags | null): NormalizedPermissions => ({
  canArchive: canArchive(flags),
  canTransition: canTransition(flags),
});

export type AuthenticatedUser = User & {
  role: NonNullable<UserRole>;
  territories: Territory[];
  firstName: string;
  lastName: string;
};

interface AuthContextValue {
  user: AuthenticatedUser | null;
  availableUsers: AuthenticatedUser[];
  isAuthenticated: boolean;
  login: (userId: string) => void;
  logout: () => void;
  hasTerritoryAccess: (territory: Territory) => boolean;
  activeTerritory: TerritoryFilter;
  setActiveTerritory: (territory: TerritoryFilter) => void;
  allowedTerritories: Territory[];
  canArchive: boolean;
  canTransition: boolean;
}

const AUTH_USERS: AuthenticatedUser[] = [
  {
    id: 'user-francesco',
    email: 'francesco.butera@nexuscrm.it',
    firstName: 'Francesco',
    lastName: 'Butera',
    role: 'SALES_MANAGER',
    territories: ['FRANCESCO'],
  },
  {
    id: 'user-john',
    email: 'john.sforza@nexuscrm.it',
    firstName: 'John',
    lastName: 'Sforza',
    role: 'SALES_REP',
    territories: ['JOHN'],
  },
  {
    id: 'user-ivan',
    email: 'ivan.cernetti@nexuscrm.it',
    firstName: 'Ivan',
    lastName: 'Cernetti',
    role: 'CEO',
    territories: ['FRANCESCO', 'JOHN', 'IVAN_CEO'],
  },
  {
    id: 'user-alex',
    email: 'alexis.salgado@nexuscrm.it',
    firstName: 'Alexis',
    lastName: 'Salgado',
    role: 'BACKOFFICE',
    territories: ['FRANCESCO', 'JOHN', 'IVAN_CEO'],
  },
];

const storageKey = 'nexus-auth-user';

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: PropsWithChildren) => {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [activeTerritory, setActiveTerritory] = useState<TerritoryFilter>('ALL');
  const [permissions, setPermissions] = useState<NormalizedPermissions>(() =>
    normalizePermissionFlags(),
  );

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return;
    }
    try {
      const parsed = JSON.parse(raw) as { id: string };
      const storedUser = AUTH_USERS.find((candidate) => candidate.id === parsed.id);
      if (storedUser) {
        setUser(storedUser);
        setActiveTerritory(isSuperUser(storedUser.role) ? 'ALL' : storedUser.territories[0] ?? 'ALL');
        setApiUserRole(storedUser.role);
      }
    } catch (error) {
      console.warn('Impossibile leggere le credenziali memorizzate', error);
      window.localStorage.removeItem(storageKey);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setPermissions(normalizePermissionFlags());
      return;
    }
    let cancelled = false;
    Api.getMyPermissions()
      .then((flags) => {
        if (!cancelled) {
          setPermissions(normalizePermissionFlags(flags));
        }
      })
      .catch((error) => {
        console.warn('Impossibile recuperare i permessi utente', error);
        if (!cancelled) {
          setPermissions(normalizePermissionFlags());
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const allowedTerritories = useMemo(() => user?.territories ?? [], [user]);

  const login = useCallback((userId: string) => {
    const selectedUser = AUTH_USERS.find((candidate) => candidate.id === userId);
    if (!selectedUser) {
      throw new Error('Credenziali non valide');
    }
    setUser(selectedUser);
    setActiveTerritory(isSuperUser(selectedUser.role) ? 'ALL' : selectedUser.territories[0] ?? 'ALL');
    setApiUserRole(selectedUser.role);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(storageKey, JSON.stringify({ id: selectedUser.id }));
    }
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setActiveTerritory('ALL');
    setPermissions(normalizePermissionFlags());
    setApiUserRole(null);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(storageKey);
    }
  }, []);

  const hasTerritoryAccess = useCallback(
    (territory: Territory) => {
      if (!user) {
        return false;
      }
      if (isSuperUser(user.role)) {
        return true;
      }
      return allowedTerritories.includes(territory);
    },
    [allowedTerritories, user]
  );

  const setTerritory = useCallback(
    (territory: TerritoryFilter) => {
      if (!user) {
        return;
      }
      if (territory === 'ALL') {
        setActiveTerritory(territory);
        return;
      }
      if (isSuperUser(user.role) || allowedTerritories.includes(territory)) {
        setActiveTerritory(territory);
      }
    },
    [allowedTerritories, user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      availableUsers: AUTH_USERS,
      isAuthenticated: Boolean(user),
      login,
      logout,
      hasTerritoryAccess,
      activeTerritory,
      setActiveTerritory: setTerritory,
      allowedTerritories,
      canArchive: permissions.canArchive,
      canTransition: permissions.canTransition,
    }),
    [
      activeTerritory,
      allowedTerritories,
      hasTerritoryAccess,
      login,
      logout,
      permissions.canArchive,
      permissions.canTransition,
      setTerritory,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve essere utilizzato all\'interno di AuthProvider');
  }
  return context;
};

export const authUsers = AUTH_USERS;
