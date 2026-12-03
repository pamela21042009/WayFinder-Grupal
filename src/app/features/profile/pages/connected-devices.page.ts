import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline, checkmarkCircleOutline, chevronDownOutline, chevronForwardOutline, closeOutline, ellipsisVertical, informationCircleOutline, laptopOutline, logOutOutline, phonePortraitOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';

addIcons({ alertCircleOutline, checkmarkCircleOutline, chevronDownOutline, chevronForwardOutline, closeOutline, ellipsisVertical, informationCircleOutline, laptopOutline, logOutOutline, phonePortraitOutline, shieldCheckmarkOutline });

interface DeviceSession {
  id: string;
  name: string;
  location: string;
  activity: string;
  icon: 'phone' | 'laptop';
  current?: boolean;
}

@Component({
  selector: 'app-connected-devices',
  templateUrl: './connected-devices.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, IonContent, IonIcon, RouterLink],
})
export class ConnectedDevicesPage {
  activeDevices: DeviceSession[] = [
    { id: 'phone-current', name: 'iPhone 15', location: 'Rep. Dominicana', activity: 'Hoy, 9:24 a. m.', icon: 'phone', current: true },
    { id: 'windows', name: 'Windows PC', location: 'Rep. Dominicana', activity: 'Ayer, 8:17 p. m.', icon: 'laptop' },
    { id: 'android', name: 'Samsung Galaxy A54', location: 'Rep. Dominicana', activity: '25 nov. 2026, 6:32 p. m.', icon: 'phone' },
  ];

  recentlyClosed: DeviceSession[] = [
    { id: 'macbook', name: 'MacBook Pro', location: 'Rep. Dominicana', activity: '20 nov. 2026, 7:45 p. m.', icon: 'laptop' },
  ];

  openMenuId: string | null = null;
  pendingLogoutId: string | null = null;
  showLogoutAllConfirmation = false;
  showClosedSessions = true;
  notice = '';

  toggleMenu(deviceId: string, event: Event): void {
    event.stopPropagation();
    this.openMenuId = this.openMenuId === deviceId ? null : deviceId;
  }

  requestLogout(deviceId: string, event: Event): void {
    event.stopPropagation();
    this.openMenuId = null;
    this.pendingLogoutId = deviceId;
  }

  confirmLogout(): void {
    const device = this.activeDevices.find((item) => item.id === this.pendingLogoutId);
    if (device && !device.current) {
      this.activeDevices = this.activeDevices.filter((item) => item.id !== device.id);
      this.recentlyClosed = [device, ...this.recentlyClosed];
      this.notice = `La sesión de muestra de ${device.name} se quitó de esta vista. No se cerró una sesión real.`;
    }
    this.pendingLogoutId = null;
  }

  confirmLogoutAll(): void {
    const otherSessions = this.activeDevices.filter((device) => !device.current);
    this.activeDevices = this.activeDevices.filter((device) => device.current);
    this.recentlyClosed = [...otherSessions, ...this.recentlyClosed];
    this.showLogoutAllConfirmation = false;
    this.notice = 'Se quitaron las sesiones de muestra de esta vista. No se cerró ninguna sesión real.';
  }

  closeNotice(): void {
    this.notice = '';
    this.pendingLogoutId = null;
    this.showLogoutAllConfirmation = false;
  }
}
