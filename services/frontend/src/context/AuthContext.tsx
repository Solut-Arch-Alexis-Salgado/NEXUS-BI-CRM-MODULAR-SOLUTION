import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { PropsWithChildren } from 'react';
import type { Territory, User, UserRole } from '../types';

const isSuperUser = (role: UserRole) => role === 'BACKOFFICE' || role === 'CEO';

export type AuthenticatedUser = User & {
  role: NonNullable<UserRole>;
  territories: Territory[];
  firstName: string;
  lastName: string;
};

type TerritoryFilter = Territory | 'ALL';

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
}

const AUTH_USERS: AuthenticatedUser[] = [
  {
    id: 'user-francesco',
    email: 'francesco.rinaldi@nexuscrm.it',
    firstName: 'Francesco',
    lastName: 'Rinaldi',
    role: 'SALES_MANAGER',
    territories: ['FRANCESCO'],
  },
  {
    id: 'user-john',
    email: 'john.bianchi@nexuscrm.it',
    firstName: 'John',
    lastName: 'Bianchi',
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
    email: 'alex.mechis@nexuscrm.it',
    firstName: 'Alex',
    lastName: 'Mechis',
    role: 'BACKOFFICE',
    territories: ['FRANCESCO', 'JOHN', 'IVAN_CEO'],
  },
];

const storageKey = 'nexus-auth-user';

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: PropsWithChildren) => {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [activeTerritory, setActiveTerritory] = useState<TerritoryFilter>('ALL');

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
      }
    } catch (error) {
      console.warn('Impossibile leggere le credenziali memorizzate', error);
      window.localStorage.removeItem(storageKey);
    }
  }, []);

  const allowedTerritories = useMemo(() => user?.territories ?? [], [user]);

  const login = useCallback((userId: string) => {
    const selectedUser = AUTH_USERS.find((candidate) => candidate.id === userId);
    if (!selectedUser) {
      throw new Error('Credenziali non valide');
    }
    setUser(selectedUser);
    setActiveTerritory(isSuperUser(selectedUser.role) ? 'ALL' : selectedUser.territories[0] ?? 'ALL');
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(storageKey, JSON.stringify({ id: selectedUser.id }));
    }
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setActiveTerritory('ALL');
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
    }),
    [activeTerritory, allowedTerritories, hasTerritoryAccess, login, logout, setTerritory, user]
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
