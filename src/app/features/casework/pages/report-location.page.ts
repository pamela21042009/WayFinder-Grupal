import { Component, ViewChild } from '@angular/core';
import type { AfterViewInit, ElementRef, OnDestroy } from '@angular/core';
import { IonContent, IonIcon } from '@ionic/angular';
import * as L from 'leaflet/dist/leaflet-src.esm.js';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './report-location.page.html',
  imports: [IonContent, IonIcon, CaseworkPageHeaderComponent],
})
export class ReportLocationPage extends CaseworkPageState implements AfterViewInit, OnDestroy {
  @ViewChild('reportLocationMap') private mapElement?: ElementRef<HTMLDivElement>;

  mapLoading = true;
  mapLoadError = false;

  private map?: L.Map;
  private mapInitializationPending = false;
  private mapResizeObserver?: ResizeObserver;
  private hasLoadedMapTiles = false;

  ngAfterViewInit(): void {
    this.initializeMap();
  }

  override ionViewDidEnter(): void {
    super.ionViewDidEnter();
    if (!this.map) this.initializeMap();
    this.scheduleMapResize();
  }

  override ngOnDestroy(): void {
    this.destroyMap();
    super.ngOnDestroy();
  }

  private initializeMap(): void {
    const element = this.mapElement?.nativeElement;
    if (!element || this.map || this.mapInitializationPending) return;

    this.mapInitializationPending = true;
    window.setTimeout(() => {
      this.mapInitializationPending = false;
      if (!element.isConnected || this.map) return;
      this.createMap(element);
    }, 80);
  }

  private createMap(element: HTMLDivElement): void {
    const demonstrationPoint: L.LatLngExpression = [18.49, -69.93];
    this.mapLoading = true;
    this.mapLoadError = false;
    this.hasLoadedMapTiles = false;

    this.map = L.map(element, {
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: true,
    }).setView(demonstrationPoint, 12);

    const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    });
    tileLayer.on('load', () => {
      this.hasLoadedMapTiles = true;
      this.mapLoading = false;
      this.mapLoadError = false;
    });
    tileLayer.on('tileerror', () => {
      if (this.hasLoadedMapTiles) return;
      this.mapLoading = false;
      this.mapLoadError = true;
    });
    tileLayer.addTo(this.map);

    L.circle(demonstrationPoint, {
      radius: 1800,
      color: '#18894e',
      weight: 2,
      fillColor: '#45a96a',
      fillOpacity: 0.16,
    }).addTo(this.map);

    L.circleMarker(demonstrationPoint, {
      radius: 8,
      color: '#ffffff',
      weight: 3,
      fillColor: '#18894e',
      fillOpacity: 1,
    }).addTo(this.map);

    L.control.zoom({ position: 'topright' }).addTo(this.map);
    this.mapResizeObserver = new ResizeObserver(() => this.scheduleMapResize());
    this.mapResizeObserver.observe(element);
    this.scheduleMapResize();
    window.setTimeout(() => this.map?.invalidateSize({ pan: false }), 300);
  }

  private scheduleMapResize(): void {
    requestAnimationFrame(() => requestAnimationFrame(() => this.map?.invalidateSize({ pan: false })));
  }

  private destroyMap(): void {
    this.map?.remove();
    this.map = undefined;
    this.mapInitializationPending = false;
    this.mapResizeObserver?.disconnect();
    this.mapResizeObserver = undefined;
  }
}
