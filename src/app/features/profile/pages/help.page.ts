import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonModal, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  arrowForwardOutline,
  bulbOutline,
  chatbubbleEllipsesOutline,
  chevronForwardOutline,
  closeOutline,
  documentTextOutline,
  headsetOutline,
  helpCircleOutline,
  notificationsOutline,
  peopleOutline,
  searchOutline,
  settingsOutline,
  shieldCheckmarkOutline,
} from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { SupportRequestsService, type SupportTopic } from '../../../core/services/support-requests.service';
import { AccountRestrictionService } from '../../../core/services/account-restriction.service';
import { CaseworkBackendService } from '../../../core/services/casework-backend.service';

addIcons({
  arrowForwardOutline,
  bulbOutline,
  chatbubbleEllipsesOutline,
  chevronForwardOutline,
  closeOutline,
  documentTextOutline,
  headsetOutline,
  helpCircleOutline,
  notificationsOutline,
  peopleOutline,
  searchOutline,
  settingsOutline,
  shieldCheckmarkOutline,
});

type HelpCategory = 'cases' | 'privacy' | 'notifications' | 'settings';

interface HelpTopic {
  id: HelpCategory;
  title: string;
  icon: string;
}

interface HelpFaq {
  id: string;
  category: HelpCategory;
  question: string;
  answer: string;
}

@Component({
  selector: 'app-help',
  templateUrl: './help.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, FormsModule, IonContent, IonIcon, IonModal, IonToast, RouterLink],
})
export class HelpPage {
  private readonly supportRequests = inject(SupportRequestsService);
  private readonly restrictions = inject(AccountRestrictionService);
  private readonly caseworkBackend = inject(CaseworkBackendService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly topics: HelpTopic[] = [
    { id: 'cases', title: 'Casos y búsquedas', icon: 'people-outline' },
    { id: 'privacy', title: 'Privacidad y seguridad', icon: 'shield-checkmark-outline' },
    { id: 'notifications', title: 'Notificaciones y avisos', icon: 'notifications-outline' },
    { id: 'settings', title: 'Configuración de la app', icon: 'settings-outline' },
  ];

  readonly faqs: HelpFaq[] = [
    {
      id: 'register-case',
      category: 'cases',
      question: '¿Cómo registrar una desaparición?',
      answer: 'Desde Crear publicación, completa los datos solicitados y revisa el resumen antes de continuar. Comparte únicamente casos ficticios o casos reales para los que tengas autorización.',
    },
    {
      id: 'publish-update',
      category: 'cases',
      question: '¿Cómo publicar una actualización?',
      answer: 'Abre el caso y elige Publicar actualización. Comparte solo información pública, útil y respetuosa; evita direcciones exactas, datos de contacto y detalles privados.',
    },
    {
      id: 'save-follow',
      category: 'cases',
      question: '¿Cómo guardar un caso o seguir a una persona?',
      answer: 'Usa el marcador de un caso para guardarlo o el botón Seguir en un perfil público. Encontrarás los elementos guardados en Guardados y seguidos.',
    },
    {
      id: 'report-false-info',
      category: 'privacy',
      question: '¿Cómo reportar información falsa o sospechosa?',
      answer: 'Usa la opción de denuncia disponible en la publicación o perfil y describe el motivo sin volver a difundir la información. Un reporte inicia una revisión; no significa que el contenido ya haya sido confirmado como falso.',
    },
    {
      id: 'protect-information',
      category: 'privacy',
      question: '¿Cómo proteger mi información personal?',
      answer: 'No publiques tu dirección, teléfono, ubicaciones exactas ni información privada de otras personas. Comparte pistas por el formulario Tengo información y no acudas a buscar o confrontar a nadie.',
    },
    {
      id: 'notifications',
      category: 'notifications',
      question: '¿Dónde puedo revisar mis notificaciones?',
      answer: 'Abre Avisos desde la barra inferior. Allí puedes consultar novedades sobre casos, actividad social y alertas de la aplicación.',
    },
    {
      id: 'settings',
      category: 'settings',
      question: '¿Dónde cambio las opciones de mi cuenta?',
      answer: 'Abre Mi perfil y toca el engranaje para entrar en Configuración. Las opciones que aún no están habilitadas mostrarán un aviso.',
    },
  ];

  searchTerm = '';
  activeCategory: HelpCategory | null = null;
  expandedFaqId: string | null = null;
  guideOpen = false;
  supportFormOpen = false;
  supportTopic: SupportTopic = 'technical';
  supportSubject = '';
  supportMessage = '';
  supportEmail = '';
  toastOpen = false;
  toastMessage = '';

  constructor() {
    if (this.route.snapshot.queryParamMap.get('supportTopic') === 'restriction-review') {
      this.supportTopic = 'restriction-review';
      this.supportSubject = 'Solicitud de revisión de cuenta restringida';
      this.supportFormOpen = true;
    }
  }

  get visibleFaqs(): HelpFaq[] {
    const term = this.searchTerm.trim().toLocaleLowerCase();
    return this.faqs.filter((faq) => {
      const matchesCategory = this.activeCategory === null || faq.category === this.activeCategory;
      const matchesSearch = !term || `${faq.question} ${faq.answer}`.toLocaleLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }

  selectTopic(category: HelpCategory): void {
    this.activeCategory = this.activeCategory === category ? null : category;
    this.expandedFaqId = null;
  }

  toggleFaq(id: string): void {
    this.expandedFaqId = this.expandedFaqId === id ? null : id;
  }

  contactSupport(): void {
    this.supportFormOpen = true;
  }

  async submitSupportRequest(): Promise<void> {
    if (this.supportSubject.trim().length < 5 || this.supportMessage.trim().length < 15) {
      this.toastMessage = 'Revisa el asunto y el mensaje antes de enviar.';
      this.toastOpen = true;
      return;
    }
    try {
      const submittedTopic = this.supportTopic;
      const request = await this.caseworkBackend.createSupportRequest({
        topic: submittedTopic, subject: this.supportSubject, message: this.supportMessage, contactEmail: this.supportEmail,
      });
      if (submittedTopic === 'restriction-review') this.restrictions.linkReviewRequest(request.id);
      this.supportFormOpen = false;
      this.supportSubject = '';
      this.supportMessage = '';
      this.supportEmail = '';
      this.supportTopic = 'technical';
      this.toastMessage = 'Tu solicitud quedó registrada para revisión.';
      if (submittedTopic === 'restriction-review') {
        void this.router.navigateByUrl('/account/restricted');
        return;
      }
      this.toastOpen = true;
    } catch (error) {
      this.toastMessage = error instanceof Error ? error.message : 'No se pudo enviar la solicitud.';
      this.toastOpen = true;
    }
  }
}
