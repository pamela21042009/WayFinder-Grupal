import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  atOutline,
  checkmarkCircleOutline,
  chatbubbleEllipsesOutline,
  heartOutline,
  informationCircleOutline,
  megaphoneOutline,
  notificationsOutline,
  peopleOutline,
  personAddOutline,
  refreshOutline,
  settingsOutline,
  shieldCheckmarkOutline,
} from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';

addIcons({
  alertCircleOutline,
  atOutline,
  checkmarkCircleOutline,
  chatbubbleEllipsesOutline,
  heartOutline,
  informationCircleOutline,
  megaphoneOutline,
  notificationsOutline,
  peopleOutline,
  personAddOutline,
  refreshOutline,
  settingsOutline,
  shieldCheckmarkOutline,
});

type PreferenceKey =
  | 'likes'
  | 'comments'
  | 'followers'
  | 'mentions'
  | 'caseAlerts'
  | 'caseUpdates'
  | 'caseReviews'
  | 'directMessages'
  | 'groupMessages'
  | 'appUpdates'
  | 'recommendations';

interface PreferenceOption {
  key: PreferenceKey;
  label: string;
  description: string;
  icon: string;
}

interface PreferenceGroup {
  title: string;
  description: string;
  icon: string;
  options: PreferenceOption[];
}

type Preferences = Record<PreferenceKey, boolean>;

const DEFAULT_PREFERENCES: Preferences = {
  likes: true,
  comments: true,
  followers: true,
  mentions: true,
  caseAlerts: true,
  caseUpdates: true,
  caseReviews: true,
  directMessages: true,
  groupMessages: true,
  appUpdates: true,
  recommendations: true,
};

@Component({
  selector: 'app-notification-preferences',
  templateUrl: './notification-preferences.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, IonContent, IonIcon, IonToast, RouterLink],
})
export class NotificationPreferencesPage {
  private readonly storageKey = 'wayfinder.notification-preferences.v1';
  private readonly route = inject(ActivatedRoute);
  generalEnabled = true;
  preferences: Preferences = this.loadPreferences();
  readonly backRoute = this.resolveBackRoute();
  toastOpen = false;
  toastMessage = '';

  readonly groups: PreferenceGroup[] = [
    {
      title: 'Actividad social',
      description: 'Mantente al tanto de lo que pasa en la comunidad.',
      icon: 'people-outline',
      options: [
        { key: 'likes', label: 'Me gusta', description: 'Cuando alguien reaccione a tus publicaciones.', icon: 'heart-outline' },
        { key: 'comments', label: 'Comentarios', description: 'Cuando alguien comente tus publicaciones.', icon: 'chatbubble-ellipses-outline' },
        { key: 'followers', label: 'Nuevos seguidores', description: 'Cuando alguien comience a seguirte.', icon: 'person-add-outline' },
        { key: 'mentions', label: 'Menciones', description: 'Cuando te mencionen en una publicación.', icon: 'at-outline' },
      ],
    },
    {
      title: 'Casos y alertas',
      description: 'Avisos de casos que publicaste o decidiste seguir.',
      icon: 'shield-checkmark-outline',
      options: [
        { key: 'caseAlerts', label: 'Nuevas alertas de casos', description: 'Cuando se publique un caso relevante para tus preferencias.', icon: 'megaphone-outline' },
        { key: 'caseUpdates', label: 'Actualizaciones de casos que sigues', description: 'Cuando haya novedades públicas en esos casos.', icon: 'refresh-outline' },
        { key: 'caseReviews', label: 'Avisos de revisión', description: 'Cuando haya novedades sobre la revisión de un caso.', icon: 'checkmark-circle-outline' },
      ],
    },
    {
      title: 'Mensajes',
      description: 'Notificaciones de tus conversaciones.',
      icon: 'chatbubble-ellipses-outline',
      options: [
        { key: 'directMessages', label: 'Nuevos mensajes', description: 'Cuando recibas un mensaje directo.', icon: 'notifications-outline' },
        { key: 'groupMessages', label: 'Mensajes en grupos', description: 'Cuando haya actividad en tus conversaciones grupales.', icon: 'people-outline' },
      ],
    },
    {
      title: 'Sistema',
      description: 'Avisos importantes sobre la aplicación.',
      icon: 'settings-outline',
      options: [
        { key: 'appUpdates', label: 'Actualizaciones de la app', description: 'Nuevas versiones o cambios importantes.', icon: 'information-circle-outline' },
        { key: 'recommendations', label: 'Recomendaciones', description: 'Sugerencias relacionadas con tus intereses.', icon: 'alert-circle-outline' },
      ],
    },
  ];

  toggleAll(): void {
    this.generalEnabled = !this.generalEnabled;
  }

  togglePreference(key: PreferenceKey): void {
    if (!this.generalEnabled) return;
    this.preferences = { ...this.preferences, [key]: !this.preferences[key] };
  }

  savePreferences(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.storageKey, JSON.stringify({ generalEnabled: this.generalEnabled, preferences: this.preferences }));
      }
      this.toastMessage = 'Preferencias guardadas en este dispositivo.';
    } catch {
      this.toastMessage = 'No se pudieron guardar las preferencias. Inténtalo de nuevo.';
    }
    this.toastOpen = true;
  }

  private loadPreferences(): Preferences {
    try {
      if (typeof localStorage === 'undefined') return { ...DEFAULT_PREFERENCES };
      const saved = localStorage.getItem(this.storageKey);
      if (!saved) return { ...DEFAULT_PREFERENCES };
      const parsed = JSON.parse(saved) as { preferences?: Partial<Preferences>; generalEnabled?: boolean };
      this.generalEnabled = parsed.generalEnabled ?? true;
      return { ...DEFAULT_PREFERENCES, ...parsed.preferences };
    } catch {
      return { ...DEFAULT_PREFERENCES };
    }
  }

  private resolveBackRoute(): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    return returnUrl === '/settings' ? '/settings' : '/notifications';
  }
}
