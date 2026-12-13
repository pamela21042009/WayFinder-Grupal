export interface FeedPost {
  id: string;
  author: string;
  authorUsername: string;
  authorInitials: string;
  authorAvatar?: string;
  published: string;
  publishedAt?: string;
  subject: string;
  image: string;
  city: string;
  reported: string;
  description: string;
  likes: number;
  comments: number;
  following: boolean;
  profileFollowing?: boolean;
  reactionPending?: boolean;
  saved?: boolean;
  savedPending?: boolean;
  followingPending?: boolean;
  liked: boolean;
  update?: string;
  isSample?: boolean;
}

// Clearly labeled sample data shown only if the live feed cannot be loaded.
export const feedPosts: FeedPost[] = [
  {
    id: 'case-001',
    author: 'María Fernández',
    authorUsername: 'maria-fernandez',
    authorInitials: 'MF',
    isSample: true,
    published: 'Hace 2 h',
    subject: 'Valeria Rodríguez',
    image: 'assets/images/cases/case-valeria.webp',
    city: 'Santo Domingo',
    reported: '14 oct. 2026',
    description: 'Vestía una sudadera oscura y jeans. Cualquier información pública y responsable puede ayudar.',
    likes: 2300,
    comments: 324,
    following: true,
    liked: false,
    update: 'Se agregó información pública para mantener al día los detalles compartidos por la comunidad.',
  },
  {
    id: 'case-002',
    author: 'Carlos M. Pérez',
    authorUsername: 'carlos-perez',
    authorInitials: 'CP',
    isSample: true,
    published: 'Hace 3 h',
    subject: 'Daniel Torres',
    image: 'assets/images/cases/case-daniel.webp',
    city: 'Santiago de los Caballeros',
    reported: '12 oct. 2026',
    description: 'Fue visto con una sudadera gris. Consulta y comparte únicamente la información pública del caso.',
    likes: 1100,
    comments: 178,
    following: false,
    liked: false,
  },
];
