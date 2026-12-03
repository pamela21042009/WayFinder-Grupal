import { Injectable } from '@angular/core';

const THEME_STORAGE_KEY = 'wayfinder-theme';

@Injectable({ providedIn: 'root' })
export class AppThemeService {
  isDarkMode = false;

  constructor() {
    try {
      this.isDarkMode = localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      this.isDarkMode = false;
    }
    this.applyTheme();
  }

  toggleDarkMode(): void {
    this.isDarkMode = !this.isDarkMode;
    this.applyTheme();
    try {
      localStorage.setItem(THEME_STORAGE_KEY, this.isDarkMode ? 'dark' : 'light');
    } catch {
      // La preferencia sigue activa durante esta sesión aunque el almacenamiento no esté disponible.
    }
  }

  private applyTheme(): void {
    document.documentElement.classList.toggle('app-dark', this.isDarkMode);
  }
}
