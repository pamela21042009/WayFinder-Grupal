import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild } from '@angular/core';

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: {
        sitekey: string;
        callback: (token: string) => void;
        'expired-callback': () => void;
        'error-callback': () => void;
        appearance?: 'always' | 'execute' | 'interaction-only';
      }) => string;
      remove: (widgetId: string) => void;
      reset: (widgetId: string) => void;
    };
  }
}

let turnstileScript: Promise<void> | null = null;

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (turnstileScript) return turnstileScript;
  turnstileScript = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('No se pudo cargar la verificación anti-bots.'));
    document.head.append(script);
  });
  return turnstileScript;
}

@Component({ selector: 'app-turnstile-widget', standalone: true, template: '<div #container></div>' })
export class TurnstileWidgetComponent implements AfterViewInit, OnDestroy {
  @Input() siteKey = '';
  @Input() appearance: 'always' | 'execute' | 'interaction-only' = 'always';
  @Output() tokenChange = new EventEmitter<string>();
  @ViewChild('container', { static: true }) private readonly container!: ElementRef<HTMLElement>;
  private widgetId = '';

  async ngAfterViewInit(): Promise<void> {
    if (!this.siteKey) return;
    try {
      await loadTurnstile();
      if (!window.turnstile) return;
      this.widgetId = window.turnstile.render(this.container.nativeElement, {
        sitekey: this.siteKey,
        callback: (token) => this.tokenChange.emit(token),
        'expired-callback': () => this.tokenChange.emit(''),
        'error-callback': () => this.tokenChange.emit(''),
        appearance: this.appearance,
      });
    } catch {
      this.tokenChange.emit('');
    }
  }

  reset(): void {
    this.tokenChange.emit('');
    if (this.widgetId) window.turnstile?.reset(this.widgetId);
  }

  ngOnDestroy(): void {
    if (this.widgetId) window.turnstile?.remove(this.widgetId);
  }
}
