export interface PublicComment {
  id: string;
  author: string;
  username?: string;
  initials: string;
  avatarUrl?: string;
  published: string;
  message: string;
  likes: number;
  liked: boolean;
  reactionPending?: boolean;
  replies?: PublicCommentReply[];
}

export interface PublicCommentReply {
  id: string;
  author: string;
  username?: string;
  initials: string;
  avatarUrl?: string;
  published: string;
  message: string;
  likes: number;
  liked: boolean;
  reactionPending?: boolean;
}

// Keep comments public and non-sensitive. Private leads belong in the case report flow.
export const publicCommentsByCase: Record<string, PublicComment[]> = {
  'case-001': [
    {
      id: 'comment-001',
      author: 'Marisol García',
      username: 'marisol-garcia',
      initials: 'MG',
      published: 'Hace 1 h',
      message: 'Gracias por compartir. Espero que esta publicación llegue a más personas.',
      likes: 4,
      liked: false,
      replies: [
        {
          id: 'reply-001',
          author: 'Jorge Méndez',
          username: 'jorge-mendez',
          initials: 'JM',
          published: 'Hace 45 min',
          message: 'De acuerdo. Compartir la publicación también puede ayudar.',
          likes: 1,
          liked: false,
        },
      ],
    },
    {
      id: 'comment-002',
      author: 'Jorge Méndez',
      username: 'jorge-mendez',
      initials: 'JM',
      published: 'Hace 50 min',
      message: 'Mantengamos el respeto y evitemos publicar información personal aquí.',
      likes: 2,
      liked: false,
    },
    {
      id: 'comment-003',
      author: 'Laura Pérez',
      username: 'laura-perez',
      initials: 'LP',
      published: 'Hace 2 h',
      message: 'Ojalá haya pronto una actualización para la comunidad.',
      likes: 1,
      liked: false,
    },
  ],
  'case-002': [
    {
      id: 'comment-004',
      author: 'Marta López',
      username: 'marta-lopez',
      initials: 'ML',
      published: 'Hace 45 min',
      message: 'Gracias por mantener la publicación actualizada.',
      likes: 3,
      liked: false,
    },
    {
      id: 'comment-005',
      author: 'Carlos Rivera',
      username: 'carlos-rivera',
      initials: 'CR',
      published: 'Hace 2 h',
      message: 'Compartir información con responsabilidad también ayuda.',
      likes: 1,
      liked: false,
    },
  ],
};
