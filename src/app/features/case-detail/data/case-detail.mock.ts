export interface PublicCaseDetail {
  id: string;
  personName: string;
  age: number;
  isMinorLimited?: boolean;
  status: string;
  country: string;
  city: string;
  area: string;
  disappearanceDate: string;
  reported: string;
  lastSeenDescription: string;
  clothingDescription: string;
  publisher: string;
  publisherUsername: string;
  publisherInitials: string;
  publisherAvatar?: string;
  isSample?: boolean;
  published: string;
  photos: string[];
  update?: string;
  updatePublishedAt?: string;
  updatePhotos?: string[];
  likes: number;
  comments: number;
}

// Public fields only; private case records, exact locations and informant contacts stay out of this view.
export const publicCaseDetails: PublicCaseDetail[] = [
  {
    id: 'case-001',
    isSample: true,
    personName: 'Valeria Rodríguez',
    age: 18,
    status: 'Búsqueda activa',
    country: 'República Dominicana',
    city: 'Santo Domingo',
    area: 'zona norte',
    disappearanceDate: '2026-10-14',
    reported: '14 oct. 2026',
    lastSeenDescription: 'Vista por última vez en la zona norte. Cualquier información pública y responsable puede ayudar.',
    clothingDescription: 'Vista por última vez en la zona norte. Cualquier información pública y responsable puede ayudar.',
    publisher: 'María Fernández',
    publisherUsername: 'maria-fernandez',
    publisherInitials: 'MF',
    published: 'Hace 2 h',
    photos: [
      'assets/images/cases/case-valeria.webp',
      'assets/images/cases/case-valeria.webp',
      'assets/images/cases/case-valeria.webp',
    ],
    update: 'Se agregó información pública para mantener al día los detalles compartidos por la comunidad.',
    likes: 2300,
    comments: 324,
  },
  {
    id: 'case-002',
    isSample: true,
    personName: 'Daniel Torres',
    age: 18,
    status: 'Búsqueda activa',
    country: 'República Dominicana',
    city: 'Santiago de los Caballeros',
    area: 'referencia general',
    disappearanceDate: '2026-10-12',
    reported: '12 oct. 2026',
    lastSeenDescription: 'Fue visto por última vez en una zona pública de la ciudad. Cualquier información pública y responsable puede ayudar.',
    clothingDescription: 'Fue visto por última vez en una zona pública de la ciudad. Cualquier información pública y responsable puede ayudar.',
    publisher: 'Carlos M. Pérez',
    publisherUsername: 'carlos-perez',
    publisherInitials: 'CP',
    published: 'Hace 3 h',
    photos: [
      'assets/images/cases/case-daniel.webp',
      'assets/images/cases/case-daniel.webp',
      'assets/images/cases/case-daniel.webp',
    ],
    likes: 1100,
    comments: 178,
  },
];
