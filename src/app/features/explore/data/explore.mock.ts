export type ExploreFilter = 'all' | 'cases' | 'people' | 'updates';

export interface ExploreCase {
  id: string;
  personName: string;
  image: string;
  city: string;
  country: string;
  reported: string;
  description: string;
  publishedDaysAgo: number;
  status: string;
  publisher?: string;
  publisherUsername?: string;
  publisherInitials?: string;
  publisherAvatar?: string;
}

export interface ExploreProfile {
  id: string;
  displayName: string;
  username: string;
  bio: string;
  initials: string;
  avatar: string;
}

export interface ExploreUpdate {
  id: string;
  author: string;
  authorUsername: string;
  initials: string;
  published: string;
  caseName: string;
  message: string;
  avatar?: string;
}

export const exploreFilters: { id: ExploreFilter; label: string; icon: string }[] = [
  { id: 'all', label: 'Todos', icon: 'flame-outline' },
  { id: 'cases', label: 'Casos', icon: 'alert-circle-outline' },
  { id: 'people', label: 'Personas', icon: 'people-outline' },
  { id: 'updates', label: 'Actualizaciones', icon: 'refresh-outline' },
];

export const exploreCities = ['Todas las ciudades', 'Santo Domingo', 'Santiago de los Caballeros'];
export const exploreDateRanges = ['Cualquier fecha', 'Últimos 7 días', 'Últimos 30 días'];
