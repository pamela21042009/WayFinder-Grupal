export interface PublicProfileActivity {
  id: string;
  kind: 'case' | 'update';
  caseId: string;
  title: string;
  message: string;
  published: string;
}

export interface PublicProfile {
  username: string;
  displayName: string;
  initials: string;
  avatarUrl?: string;
  bio: string;
  publishedCases: number;
  followers: number;
  following: number;
  followingProfile: boolean;
  activity: PublicProfileActivity[];
}

// P-09 lists only public cases and case updates; comments, likes and supported cases stay off the public profile.
export const publicProfiles: Record<string, PublicProfile> = {
  'maria-fernandez': {
    username: 'maria-fernandez',
    displayName: 'María Fernández',
    initials: 'MF',
    bio: 'Comparto publicaciones públicas y acompaño a la comunidad con respeto.',
    publishedCases: 1,
    followers: 128,
    following: 35,
    followingProfile: false,
    activity: [
      {
        id: 'maria-case-001',
        kind: 'case',
        caseId: 'case-001',
        title: 'Publicó un caso',
        message: 'Consulta y comparte únicamente la información pública de esta publicación.',
        published: 'Hace 2 h',
      },
      {
        id: 'maria-update-001',
        kind: 'update',
        caseId: 'case-001',
        title: 'Compartió una actualización pública',
        message: 'Se añadió información para mantener al día la publicación.',
        published: 'Hace 1 día',
      },
    ],
  },
  'carlos-perez': {
    username: 'carlos-perez',
    displayName: 'Carlos M. Pérez',
    initials: 'CP',
    bio: 'Siempre apoyando la difusión responsable de casos públicos.',
    publishedCases: 1,
    followers: 2400,
    following: 317,
    followingProfile: false,
    activity: [
      {
        id: 'carlos-case-002',
        kind: 'case',
        caseId: 'case-002',
        title: 'Publicó un caso',
        message: 'La publicación reúne información general compartida por la comunidad.',
        published: 'Hace 2 h',
      },
      {
        id: 'carlos-update-002',
        kind: 'update',
        caseId: 'case-002',
        title: 'Compartió una actualización pública',
        message: 'La publicación se mantiene actualizada con información general.',
        published: 'Hace 1 día',
      },
    ],
  },
  'maria-lopez': {
    username: 'maria-lopez',
    displayName: 'María López',
    initials: 'ML',
    bio: 'Aporto a la comunidad con información pública y mensajes respetuosos.',
    publishedCases: 0,
    followers: 46,
    following: 18,
    followingProfile: false,
    activity: [
      {
        id: 'maria-lopez-update-001',
        kind: 'update',
        caseId: 'case-001',
        title: 'Compartió una actualización pública',
        message: 'Se recibió un nuevo dato público sobre el caso. Gracias por compartir.',
        published: 'Hace 2 h',
      },
    ],
  },
};
