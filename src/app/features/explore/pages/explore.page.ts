import { AfterViewInit, Component, ElementRef, inject, OnDestroy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  arrowForward,
  bookmarkOutline,
  calendarOutline,
  ellipsisHorizontal,
  flameOutline,
  globeOutline,
  locationOutline,
  mapOutline,
  megaphoneOutline,
  notificationsOutline,
  optionsOutline,
  peopleOutline,
  refreshOutline,
  searchOutline,
  shareSocialOutline,
  starOutline,
  trendingUpOutline,
} from 'ionicons/icons';
import {
  exploreCases,
  exploreCities,
  exploreDateRanges,
  exploreFilters,
  exploreStatuses,
  exploreUpdates,
  type ExploreCase,
  type ExploreFilter,
  type ExploreUpdate,
} from '../data/explore.mock';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { ShareLinkDialogComponent } from '../../../shared/components/share-link-dialog/share-link-dialog.component';
import { PublicCaseShareService, type ShareCaseResult } from '../../../core/services/public-case-share.service';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { NotificationsStore } from '../../notifications/data/notifications.store';
import * as L from 'leaflet/dist/leaflet-src.esm.js';

addIcons({
  alertCircleOutline,
  arrowForward,
  bookmarkOutline,
  calendarOutline,
  ellipsisHorizontal,
  flameOutline,
  globeOutline,
  locationOutline,
  mapOutline,
  megaphoneOutline,
  notificationsOutline,
  optionsOutline,
  peopleOutline,
  refreshOutline,
  searchOutline,
  shareSocialOutline,
  starOutline,
  trendingUpOutline,
});

@Component({
  selector: 'app-explore',
  templateUrl: 'explore.page.html',
  imports: [BrandMarkComponent, BottomNavigationComponent, FormsModule, IonContent, IonIcon, IonToast, RouterLink, ShareLinkDialogComponent],
})
export class ExplorePage implements AfterViewInit, OnDestroy {
  private readonly shareService = inject(PublicCaseShareService);
  private readonly notificationsStore = inject(NotificationsStore);
  searchTerm = '';

  get unreadNotificationsCount(): number { return this.notificationsStore.unreadCount(); }
  activeFilter: ExploreFilter = 'all';
  showFilters = false;
  mapExpanded = false;
  @ViewChild('exploreMap') private mapElement?: ElementRef<HTMLDivElement>;
  selectedMapCase: ExploreCase | null = null;
  private map?: L.Map;
  private mapInitializationPending = false;
  private markerLayer?: L.LayerGroup;
  private mapResizeObserver?: ResizeObserver;
  private visitorCoordinates: { latitude: number; longitude: number } | null = null;
  selectedCity = 'Todas las ciudades';
  selectedDate = 'Cualquier fecha';
  selectedStatus = 'Todos los estados';
  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';

  readonly filters = exploreFilters;
  readonly cities = exploreCities;
  readonly dateRanges = exploreDateRanges;
  readonly statuses = exploreStatuses;
  readonly cases: ExploreCase[] = exploreCases;
  readonly updates: ExploreUpdate[] = exploreUpdates;

  get filteredCases(): ExploreCase[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return this.cases.filter((item) => {
      const matchesQuery = !query || `${item.personName} ${item.city} ${item.country} ${item.description}`.toLocaleLowerCase().includes(query);
      const matchesCity = this.selectedCity === 'Todas las ciudades' || item.city === this.selectedCity;
      const matchesStatus = this.selectedStatus === 'Todos los estados' || item.status === this.selectedStatus;
      const matchesDate = this.selectedDate === 'Cualquier fecha' || (this.selectedDate === 'Últimos 7 días' ? item.publishedDaysAgo <= 7 : item.publishedDaysAgo <= 30);
      const matchesFilter = this.activeFilter !== 'nearby' || (this.visitorCoordinates !== null && this.distanceKm(this.visitorCoordinates.latitude, this.visitorCoordinates.longitude, item.latitude, item.longitude) <= 50);
      return matchesQuery && matchesCity && matchesStatus && matchesDate && matchesFilter;
    });
  }

  get filteredUpdates(): ExploreUpdate[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    if (this.activeFilter === 'cases' || this.activeFilter === 'nearby') return [];
    return this.updates.filter((item) => !query || `${item.author} ${item.caseName} ${item.message}`.toLocaleLowerCase().includes(query));
  }

  selectFilter(filter: ExploreFilter): void {
    if (filter === 'nearby') {
      this.selectNearbyFilter();
      return;
    }
    this.activeFilter = filter;
    this.selectedMapCase = null;
    if (this.map) this.updateMapMarkers();
    if (filter === 'updates') this.destroyMap();
    else if (!this.map) window.setTimeout(() => this.initializeMap(), 0);
  }

  ngAfterViewInit(): void {
    this.initializeMap();
  }

  ionViewDidEnter(): void {
    if (!this.map) this.initializeMap();
    this.scheduleMapResize();
  }

  ngOnDestroy(): void {
    this.destroyMap();
  }

  toggleMapSize(): void {
    this.mapExpanded = !this.mapExpanded;
    window.setTimeout(() => this.map?.invalidateSize({ pan: false, debounceMoveend: true }), 240);
  }

  private initializeMap(): void {
    const element = this.mapElement?.nativeElement;
    if (!element || this.map || this.mapInitializationPending || this.activeFilter === 'updates') return;

    // Ionic may still be finishing its page transition when Angular creates this view.
    // Wait until the map has its final layout width before Leaflet requests tiles.
    this.mapInitializationPending = true;
    window.setTimeout(() => {
      this.mapInitializationPending = false;
      if (!element.isConnected || this.map || this.activeFilter === 'updates') return;
      this.createMap(element);
    }, 80);
  }

  private createMap(element: HTMLDivElement): void {
    this.map = L.map(element, {
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: true,
    }).setView([18.9, -70.3], 7);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    }).addTo(this.map);
    L.control.zoom({ position: 'topright' }).addTo(this.map);
    this.markerLayer = L.layerGroup().addTo(this.map);
    this.updateMapMarkers();
    this.mapResizeObserver = new ResizeObserver(() => this.scheduleMapResize());
    this.mapResizeObserver.observe(element);
    this.scheduleMapResize();
    window.setTimeout(() => this.map?.invalidateSize({ pan: false }), 300);
  }

  private scheduleMapResize(): void {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => this.map?.invalidateSize({ pan: false }));
    });
  }

  private updateMapMarkers(): void {
    if (!this.map || !this.markerLayer) return;
    this.markerLayer.clearLayers();
    const mapCases = this.filteredCases;
    for (const item of mapCases) {
      const marker = L.marker([item.latitude, item.longitude], {
        icon: L.divIcon({
          className: 'explore-case-marker-wrap',
          html: '<span class="explore-case-marker"><span></span></span>',
          iconSize: [30, 38],
          iconAnchor: [15, 34],
        }),
        title: `Caso en zona aproximada: ${item.city}`,
        alt: `Caso en ${item.city}`,
      });
      marker.on('click', () => { this.selectedMapCase = item; });
      marker.addTo(this.markerLayer);
    }
    if (mapCases.length > 1) {
      this.map.fitBounds(L.latLngBounds(mapCases.map((item) => L.latLng(item.latitude, item.longitude))), { padding: [34, 34], maxZoom: 9 });
    } else if (mapCases.length === 1) {
      this.map.setView([mapCases[0].latitude, mapCases[0].longitude], 9);
    }
  }

  private destroyMap(): void {
    this.map?.remove();
    this.map = undefined;
    this.mapInitializationPending = false;
    this.markerLayer = undefined;
    this.mapResizeObserver?.disconnect();
    this.mapResizeObserver = undefined;
  }

  refreshMap(): void {
    if (this.selectedMapCase && !this.filteredCases.some((item) => item.id === this.selectedMapCase?.id)) {
      this.selectedMapCase = null;
    }
    this.updateMapMarkers();
  }

  private selectNearbyFilter(): void {
    if (!navigator.geolocation) {
      this.showToast('Este dispositivo no permite consultar la ubicación. Puedes filtrar por ciudad.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        this.visitorCoordinates = { latitude: coords.latitude, longitude: coords.longitude };
        this.activeFilter = 'nearby';
        this.selectedMapCase = null;
        if (!this.map) window.setTimeout(() => this.initializeMap(), 0);
        else {
          this.updateMapMarkers();
          this.map.invalidateSize();
        }
      },
      () => this.showToast('No se obtuvo tu ubicación. Puedes buscar por ciudad o volver a permitir el acceso.'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  private distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const radians = (degrees: number) => degrees * Math.PI / 180;
    const deltaLat = radians(lat2 - lat1);
    const deltaLon = radians(lon2 - lon1);
    const value = Math.sin(deltaLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(deltaLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  async shareCase(item: ExploreCase): Promise<void> {
    try {
      const result = await this.shareService.shareCase(item.id, item.personName, item.city);
      this.handleShareResult(result);
    } catch {
      this.showToast('No se pudo abrir las opciones para compartir. Inténtalo de nuevo.');
    }
  }

  private handleShareResult(result: ShareCaseResult): void {
    if (result.outcome === 'copied') this.showToast('Enlace del caso copiado.');
    if (result.outcome === 'manual') {
      this.shareLinkUrl = result.url;
      this.shareLinkOpen = true;
    }
    if (result.outcome === 'unavailable' || (result.outcome === 'shared' && !result.url)) {
      this.showToast('Para compartir un enlace público, WayFinder necesita tener un dominio configurado.');
    }
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }

  resetFilters(): void {
    this.selectedCity = 'Todas las ciudades';
    this.selectedDate = 'Cualquier fecha';
    this.selectedStatus = 'Todos los estados';
    this.activeFilter = 'all';
    this.selectedMapCase = null;
    this.refreshMap();
  }
}
