import { Component, OnDestroy } from '@angular/core';
import { inject } from '@angular/core';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { AppThemeService } from './core/services/app-theme.service';
import { MessagesStore } from './features/messages/data/messages.store';
import { NotificationsStore } from './features/notifications/data/notifications.store';
import { LiveDataSyncService } from './core/services/live-data-sync.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent implements OnDestroy {
  private readonly messages = inject(MessagesStore);
  private readonly notifications = inject(NotificationsStore);
  private readonly liveDataSync = inject(LiveDataSyncService);
  private keyboardListeners: PluginListenerHandle[] = [];
  private destroyed = false;
  private viewportCleanup?: () => void;

  constructor(_theme: AppThemeService) {
    this.liveDataSync.start();
    this.notifications.startLiveUpdates(async () => {
      try { await this.messages.load(true); }
      catch (error) { console.warn('No se pudo actualizar el contador de mensajes.', error); }
    });
    this.trackKeyboardVisibility();
  }

  private async trackKeyboardVisibility(): Promise<void> {
    let hasNativeKeyboardEvents = false;
    if (Capacitor.isNativePlatform()) {
      try {
        const handles = await Promise.all([
          Keyboard.addListener('keyboardWillShow', () => this.setKeyboardOpen(true)),
          Keyboard.addListener('keyboardWillHide', () => this.setKeyboardOpen(false)),
        ]);
        if (this.destroyed) {
          await Promise.all(handles.map((handle) => handle.remove()));
          return;
        }
        this.keyboardListeners = handles;
        hasNativeKeyboardEvents = true;
      } catch (error) {
        console.warn('No se pudo observar el estado del teclado nativo.', error);
      }
    }

    if (hasNativeKeyboardEvents) return;
    const viewport = window.visualViewport;
    if (!viewport) return;

    let baselineHeight = Math.max(viewport.height, window.innerHeight);
    let fieldFocused = false;
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    const isTextEntry = (target: EventTarget | null): boolean =>
      target instanceof HTMLElement && target.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, select, ion-input, ion-textarea, [contenteditable="true"]');
    const onFocusIn = (event: Event): void => {
      if (!isTextEntry(event.target)) return;
      if (blurTimer) clearTimeout(blurTimer);
      fieldFocused = true;
      baselineHeight = Math.max(baselineHeight, viewport.height, window.innerHeight);
      this.syncKeyboardFromViewport(viewport.height, baselineHeight, fieldFocused);
    };
    const onFocusOut = (): void => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        fieldFocused = isTextEntry(document.activeElement);
        this.syncKeyboardFromViewport(viewport.height, baselineHeight, fieldFocused);
      }, 120);
    };
    const onResize = (): void => {
      if (!fieldFocused && viewport.height > baselineHeight * 0.75) {
        baselineHeight = Math.max(viewport.height, window.innerHeight);
      }
      this.syncKeyboardFromViewport(viewport.height, baselineHeight, fieldFocused);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    viewport.addEventListener('resize', onResize);
    this.viewportCleanup = () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      viewport.removeEventListener('resize', onResize);
      if (blurTimer) clearTimeout(blurTimer);
    };
  }

  private syncKeyboardFromViewport(viewportHeight: number, baselineHeight: number, fieldFocused: boolean): void {
    this.setKeyboardOpen(fieldFocused && baselineHeight - viewportHeight > 120);
  }

  private setKeyboardOpen(isOpen: boolean): void {
    document.documentElement.classList.toggle('keyboard-open', isOpen);
  }

  async ngOnDestroy(): Promise<void> {
    this.destroyed = true;
    this.setKeyboardOpen(false);
    this.viewportCleanup?.();
    await Promise.all(this.keyboardListeners.map((handle) => handle.remove()));
    this.keyboardListeners = [];
  }
}
