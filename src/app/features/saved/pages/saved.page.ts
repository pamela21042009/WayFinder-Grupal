import { Component, inject } from '@angular/core';
import { Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  bookmark,
  bookmarkOutline,
  calendarOutline,
  checkmarkOutline,
  chevronForwardOutline,
  closeOutline,
  informationCircleOutline,
  locationOutline,
  notifications,
  notificationsOffOutline,
  personOutline,
  searchOutline,
  trashOutline,
} from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { publicCaseDetails, type PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { publicProfiles, type PublicProfile } from '../../profile/data/public-profiles.mock';
import { SavedContentService } from '../../../core/services/saved-content.service';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';

addIcons({
  bookmark,
  bookmarkOutline,
  calendarOutline,
  checkmarkOutline,
  chevronForwardOutline,
  closeOutline,
  informationCircleOutline,
  locationOutline,
  notifications,
  notificationsOffOutline,
  personOutline,
  searchOutline,
  trashOutline,
});

type SavedTab = 'cases' | 'people';

@Component({
  selector: 'app-saved',
  templateUrl: './saved.page.html',
  imports: [BackButtonComponent, BottomNavigationComponent, BrandMarkComponent, IonContent, IonIcon, IonToast, RouterLink],
})
export class SavedPage {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  readonly savedContent = inject(SavedContentService);
  currentTab: SavedTab = this.readInitialTab();
  toastOpen = false;
  toastMessage = '';

  get savedCases(): PublicCaseDetail[] {
    const saved = new Set(this.savedContent.getSavedCaseIds());
    return publicCaseDetails.filter((item) => saved.has(item.id));
  }

  get followedPeople(): PublicProfile[] {
    const followed = new Set(this.savedContent.getFollowedUsernames());
    return Object.values(publicProfiles).filter((profile) => followed.has(profile.username));
  }

  private readInitialTab(): SavedTab {
    return this.router.url.includes('tab=people') ? 'people' : 'cases';
  }

  selectTab(tab: SavedTab): void {
    this.currentTab = tab;
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    void this.router.navigateByUrl('/home');
  }

  openCase(caseId: string): void {
    void this.router.navigate(['/cases', caseId]);
  }

  removeCase(caseId: string): void {
    this.savedContent.toggleSavedCase(caseId);
    this.showToast('Caso quitado de Guardados.');
  }

  toggleNotifications(caseId: string): void {
    const enabled = this.savedContent.toggleCaseNotifications(caseId);
    this.showToast(enabled ? 'Avisos activados para este caso.' : 'Avisos desactivados para este caso.');
  }

  toggleFollow(profile: PublicProfile): void {
    const following = this.savedContent.toggleFollowing(profile.username);
    this.showToast(following ? `Ahora sigues a ${profile.displayName}.` : `Dejaste de seguir a ${profile.displayName}.`);
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
