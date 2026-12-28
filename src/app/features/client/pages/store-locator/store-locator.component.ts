import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, forkJoin, of, Subscription } from 'rxjs';

import * as L from 'leaflet';
import { BranchHours } from '../../../branches/models/branch-hours.model';
import { Branch } from '../../../branches/models/branch.model';
import { BranchService } from '../../../branches/services/branch.service';
import { loadAllPages } from '../../../../shared/utils/load-all-pages';
import { normalizeSearchText } from '../../../../shared/utils/normalize-search-text';
import { getStoreArea } from './store-area';
import { SESSION_KEYS } from '../../../../core/constants/app.constants';

type StoreService = '' | 'pickup' | 'delivery' | 'both';
interface StoreFilters {
  city: string;
  district: string;
  service: StoreService;
  query: string;
}

@Component({
  selector: 'app-store-locator',
  templateUrl: './store-locator.component.html',
  styleUrls: ['./store-locator.component.scss']
})
export class StoreLocatorComponent implements OnInit, OnDestroy {
  allBranches: Branch[] = [];
  filteredBranches: Branch[] = [];
  selectedBranch: Branch | null = null;
  userLocation: L.LatLngLiteral | null = null;
  branchHoursByBranchId: Record<string, BranchHours[]> = {};
  expandedHoursBranchId: string | null = null;

  loading = false;
  loadError = false;

  map!: L.Map;
  markers: L.Marker[] = [];
  markerByBranchId = new Map<string, L.Marker>();
  private geocodeCache = new Map<string, L.LatLngLiteral>();
  userLocationMarker: L.Marker | null = null;
  private tileLayers: Record<string, L.TileLayer> = {};
  private branchIcon!: L.Icon;
  private selectedBranchIcon!: L.Icon;
  activeMapMode: 'street' | 'satellite' | 'light' | 'dark' = 'street';

  filters: StoreFilters = { city: '', district: '', service: '', query: '' };
  cities: { key: string; label: string }[] = [];
  districts: { key: string; label: string }[] = [];
  private appliedFilters = { ...this.filters };
  private areas = new Map<string, ReturnType<typeof getStoreArea>>();
  private readonly requests = new Subscription();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly branchService: BranchService
  ) { }

  ngOnInit(): void {
    this.initMap();
    this.requests.add(this.route.queryParamMap.subscribe(params => {
      this.filters.query = params.get('q') || '';
      this.search();
    }));
    this.loadBranches();
  }

  ngOnDestroy(): void {
    this.requests.unsubscribe();
    this.map?.remove();
  }

  private initMap(): void {
    this.map = L.map('store-locator-map', {
      center: [21.028511, 105.804817],
      zoom: 12,
      zoomControl: false
    });

    const streetTiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    });
    this.tileLayers = {
      street: streetTiles,
      satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
        attribution: 'Tiles © Esri'
      }),
      light: streetTiles,
      dark: streetTiles
    };

    this.tileLayers[this.activeMapMode].addTo(this.map);
    this.configureMarkerIcons();
  }

  loadBranches(): void {
    this.loading = true;
    this.loadError = false;
    this.requests.add(loadAllPages(page => this.branchService.getActiveBranches(page, 100, false))
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (branches) => {
          this.allBranches = branches;
          this.areas = new Map(branches.map(branch => [branch.id, getStoreArea(branch.address)]));
          this.cities = this.areaOptions(Array.from(this.areas.values(), area => area.city));
          this.hydrateBranchHours(this.allBranches);
          this.applyFilters();
        },
        error: () => {
          this.loadError = true;
        }
      }));
  }

  changeCity(city: string): void {
    this.filters.city = city;
    this.filters.district = '';
    this.districts = city ? this.areaOptions(Array.from(this.areas.values())
      .filter(area => normalizeSearchText(area.city) === city)
      .map(area => area.district)) : [];
  }

  search(): void {
    this.appliedFilters = { ...this.filters, query: normalizeSearchText(this.filters.query.trim()) };
    this.applyFilters(true);
  }

  private areaOptions(labels: string[]): { key: string; label: string }[] {
    const options = new Map<string, string>();
    labels.filter(Boolean).forEach(label => options.set(normalizeSearchText(label), label));
    return Array.from(options, ([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi', { numeric: true }));
  }

  private applyFilters(scrollToResults = false): void {
    const { city, district, service, query } = this.appliedFilters;
    const filtered = this.allBranches.filter(branch => {
      const area = this.areas.get(branch.id);
      if (city && (!area || normalizeSearchText(area.city) !== city)) return false;
      if (district && (!area || normalizeSearchText(area.district) !== district)) return false;
      if ((service === 'pickup' || service === 'both') && !branch.supportsPickup) return false;
      if ((service === 'delivery' || service === 'both') && !branch.supportsDelivery) return false;
      return !query || [branch.name, branch.address, branch.phone, branch.email]
        .some(value => value && normalizeSearchText(value).includes(query));
    });

    this.filteredBranches = filtered;
    if (!filtered.some(branch => branch.id === this.selectedBranch?.id)) {
      this.selectedBranch = filtered[0] || null;
    }
    this.updateMapMarkers();
    if (scrollToResults) {
      document.getElementById('store-branch-list')?.scrollTo(0, 0);
    }
  }

  private updateMapMarkers(): void {
    if (!this.map) return;

    this.map.stop();
    this.markers.forEach(m => this.map.removeLayer(m));
    this.markers = [];
    this.markerByBranchId.clear();

    const bounds = L.latLngBounds([]);

    this.filteredBranches.forEach(branch => {
      const latLng = this.getBranchLatLng(branch);
      if (latLng) {
        const marker = L.marker(latLng, { icon: this.getBranchIcon(branch) })
          .addTo(this.map)
          .bindPopup(this.branchPopup(branch), { className: 'pine-map-popup' })
          .on('click', () => {
            this.selectBranch(branch);
          });
        this.markers.push(marker);
        this.markerByBranchId.set(branch.id, marker);
        bounds.extend(latLng);
      }
    });

    if (this.markers.length > 0 && this.map.getSize().x > 0) {
      this.map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
    }
  }

  selectBranch(branch: Branch): void {
    this.selectedBranch = branch;
    this.refreshMarkerIcons();
    void this.focusBranchOnMap(branch);
  }

  private async focusBranchOnMap(branch: Branch): Promise<void> {
    if (!this.map) return;

    const latLng = this.getBranchLatLng(branch) ?? await this.geocodeBranchAddress(branch);
    if (!latLng || this.requests.closed || this.selectedBranch?.id !== branch.id
      || !this.filteredBranches.some(result => result.id === branch.id)) return;

    let marker = this.markerByBranchId.get(branch.id);
    if (!marker) {
      marker = L.marker(latLng, { icon: this.getBranchIcon(branch) })
        .addTo(this.map)
        .bindPopup(this.branchPopup(branch), { className: 'pine-map-popup' })
        .on('click', () => this.selectBranch(branch));
      this.markers.push(marker);
      this.markerByBranchId.set(branch.id, marker);
    }

    marker.setLatLng(latLng);
    this.map.flyTo(latLng, 17, { animate: true, duration: 0.8 });

    window.setTimeout(() => {
      if (this.markerByBranchId.get(branch.id) === marker && this.selectedBranch?.id === branch.id) marker?.openPopup();
    }, 850);
  }

  confirmBranch(branch: Branch): void {
    if (!this.isBranchOrderable(branch)) {
      return;
    }

    sessionStorage.setItem(SESSION_KEYS.branchId, branch.id);
    sessionStorage.setItem(SESSION_KEYS.branchName, branch.name);
    this.router.navigate(['/menu']);
  }

  openBranchChat(branch: Branch, event: Event): void {
    event.stopPropagation();
    sessionStorage.setItem(SESSION_KEYS.branchId, branch.id);
    sessionStorage.setItem(SESSION_KEYS.branchName, branch.name);
    this.router.navigate(['/chat'], { queryParams: { branchId: branch.id } });
  }

  getStatusClass(branch: Branch): string {
    return this.getOperatingState(branch).status;
  }

  getStatusText(branch: Branch): string {
    return this.getOperatingState(branch).label;
  }

  isBranchOrderable(branch: Branch): boolean {
    return this.isActiveBranch(branch);
  }

  getTodayHoursLabel(branch: Branch): string {
    const todayHours = this.getTodayHours(branch);

    if (!todayHours) {
      return 'Chưa có lịch hôm nay';
    }

    if (todayHours.closed) {
      return 'Hôm nay nghỉ';
    }

    return `Hôm nay: ${this.formatTime(todayHours.openTime)} - ${this.formatTime(todayHours.closeTime)}`;
  }

  toggleHours(branch: Branch, event: Event): void {
    event.stopPropagation();
    this.expandedHoursBranchId = this.expandedHoursBranchId === branch.id ? null : branch.id;
  }

  isHoursExpanded(branch: Branch): boolean {
    return this.expandedHoursBranchId === branch.id;
  }

  getWeeklyHours(branch: Branch): BranchHours[] {
    return [...(this.branchHoursByBranchId[branch.id] ?? [])].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  }

  getDayLabel(dayOfWeek: number): string {
    const labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    return labels[dayOfWeek - 1] ?? `T${dayOfWeek}`;
  }

  getHoursRangeLabel(hours: BranchHours): string {
    return hours.closed ? 'Nghỉ' : `${this.formatTime(hours.openTime)} - ${this.formatTime(hours.closeTime)}`;
  }

  isToday(hours: BranchHours): boolean {
    return hours.dayOfWeek === (new Date().getDay() || 7);
  }

  getPreparationText(branch: Branch): string {
    const minutes = branch.averagePreparationMinutes || 15;
    return `${minutes} phút`;
  }

  setMapMode(mode: 'street' | 'satellite' | 'light' | 'dark'): void {
    if (!this.map || this.activeMapMode === mode) { return; }

    const currentLayer = this.tileLayers[this.activeMapMode];
    const nextLayer = this.tileLayers[mode];
    if (currentLayer !== nextLayer) {
      currentLayer.removeFrom(this.map);
      nextLayer.addTo(this.map);
    }
    this.activeMapMode = mode;
  }

  zoomIn(): void {
    this.map?.zoomIn();
  }

  zoomOut(): void {
    this.map?.zoomOut();
  }

  resetMapView(): void {
    this.updateMapMarkers();
  }

  locateUser(): void {
    if (!navigator.geolocation || !this.map) { return; }

    navigator.geolocation.getCurrentPosition(position => {
      if (this.requests.closed) return;
      this.userLocation = {
        lat: position.coords.latitude,
        lng: position.coords.longitude
      };
      const latLng: L.LatLngExpression = [this.userLocation.lat, this.userLocation.lng];

      if (this.userLocationMarker) {
        this.map.removeLayer(this.userLocationMarker);
      }

      this.userLocationMarker = L.marker(latLng, { icon: this.createUserIcon() })
        .addTo(this.map)
        .bindPopup('Vị trí của bạn');
      this.map.setView(latLng, 15, { animate: true });

    });
  }

  distanceLabel(branch: Branch): string {
    if (!this.userLocation || !branch.latitude || !branch.longitude) {
      return 'Pine Drink';
    }

    const distance = this.distanceToBranch(branch);
    return distance < 1 ? `${Math.round(distance * 1000)} m` : `${distance.toFixed(1)} km`;
  }

  private distanceToBranch(branch: Branch): number {
    if (!this.userLocation || !branch.latitude || !branch.longitude) {
      return Number.POSITIVE_INFINITY;
    }

    const earthRadiusKm = 6371;
    const dLat = this.toRadians(branch.latitude - this.userLocation.lat);
    const dLng = this.toRadians(branch.longitude - this.userLocation.lng);
    const userLat = this.toRadians(this.userLocation.lat);
    const branchLat = this.toRadians(branch.latitude);
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(userLat) * Math.cos(branchLat) * Math.sin(dLng / 2) ** 2;

    return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  private toRadians(value: number): number {
    return value * Math.PI / 180;
  }

  private configureMarkerIcons(): void {
    this.branchIcon = L.icon({
      iconRetinaUrl: 'assets/marker-icon-2x.png',
      iconUrl: 'assets/marker-icon.png',
      shadowUrl: 'assets/marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
      tooltipAnchor: [16, -28],
      shadowSize: [41, 41]
    });

    this.selectedBranchIcon = L.icon({
      iconRetinaUrl: 'assets/marker-icon-2x.png',
      iconUrl: 'assets/marker-icon.png',
      shadowUrl: 'assets/marker-shadow.png',
      iconSize: [30, 49],
      iconAnchor: [15, 49],
      popupAnchor: [1, -42],
      tooltipAnchor: [16, -32],
      shadowSize: [45, 45]
    });

    L.Marker.prototype.options.icon = this.branchIcon;
  }

  private getBranchIcon(branch: Branch): L.Icon {
    return this.selectedBranch?.id === branch.id ? this.selectedBranchIcon : this.branchIcon;
  }

  private refreshMarkerIcons(): void {
    this.filteredBranches.forEach(branch => {
      const marker = this.markerByBranchId.get(branch.id);
      marker?.setIcon(this.getBranchIcon(branch));
    });
  }

  private createUserIcon(): L.DivIcon {
    return L.divIcon({
      className: 'pine-user-marker',
      html: '<span class="material-symbols-outlined">near_me</span>',
      iconSize: [42, 42],
      iconAnchor: [21, 21]
    });
  }

  private getBranchLatLng(branch: Branch): L.LatLngLiteral | null {
    if (branch.latitude == null || branch.longitude == null) return null;
    const lat = Number(branch.latitude);
    const lng = Number(branch.longitude);

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return null;
    }

    return { lat, lng };
  }

  private async geocodeBranchAddress(branch: Branch): Promise<L.LatLngLiteral | null> {
    const address = branch.address?.trim();
    if (!address) return null;

    const cacheKey = address.toLowerCase();
    const cached = this.geocodeCache.get(cacheKey);
    if (cached) return cached;

    try {
      const params = new URLSearchParams({
        q: address,
        format: 'json',
        limit: '1'
      });
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`);
      const results = await response.json() as Array<{ lat: string; lon: string }>;
      const first = results[0];
      if (!first) return null;

      const latLng = { lat: Number(first.lat), lng: Number(first.lon) };
      if (!Number.isFinite(latLng.lat) || !Number.isFinite(latLng.lng)) return null;

      branch.latitude = latLng.lat;
      branch.longitude = latLng.lng;
      this.geocodeCache.set(cacheKey, latLng);
      return latLng;
    } catch {
      return null;
    }
  }

  private hydrateBranchHours(branches: Branch[]): void {
    const hasEmbeddedHours = branches.some((branch) => Array.isArray(branch.hours));

    if (hasEmbeddedHours) {
      this.branchHoursByBranchId = branches.reduce<Record<string, BranchHours[]>>((acc, branch) => {
        acc[branch.id] = branch.hours ?? [];
        return acc;
      }, {});
      return;
    }

    this.loadBranchHours(branches);
  }

  private loadBranchHours(branches: Branch[]): void {
    if (!branches.length) {
      this.branchHoursByBranchId = {};
      return;
    }
    const requests = branches.map((branch) =>
      this.branchService.getBranchHours(branch.id, false).pipe(
        catchError(() => of([] as BranchHours[]))
      )
    );

    this.requests.add(forkJoin(requests).subscribe({
      next: (hoursGroups) => {
        this.branchHoursByBranchId = branches.reduce<Record<string, BranchHours[]>>((acc, branch, index) => {
          acc[branch.id] = hoursGroups[index] ?? [];
          return acc;
        }, {});
        this.applyFilters();
      },
      error: () => {
        this.branchHoursByBranchId = {};
      }
    }));
  }

  private getTodayHours(branch: Branch): BranchHours | null {
    const today = new Date().getDay() || 7;
    return this.getWeeklyHours(branch).find((hours) => hours.dayOfWeek === today) ?? null;
  }

  private getOperatingState(branch: Branch): { status: 'open' | 'closing-soon' | 'closed' | 'unknown'; label: string } {
    if (!this.isActiveBranch(branch)) {
      return { status: 'closed', label: 'Tạm ngưng' };
    }

    const todayHours = this.getTodayHours(branch);
    if (!todayHours) {
      return { status: 'unknown', label: 'Chưa có lịch' };
    }

    if (todayHours.closed) {
      return { status: 'closed', label: this.getNextOpeningLabel(branch) };
    }

    const now = new Date();
    const openAt = this.timeToDate(todayHours.openTime, now);
    const closeAt = this.timeToDate(todayHours.closeTime, now);

    if (now >= openAt && now <= closeAt) {
      const minutesToClose = Math.round((closeAt.getTime() - now.getTime()) / 60000);
      if (minutesToClose <= 45) {
        return { status: 'closing-soon', label: `Sắp đóng · còn ${minutesToClose} phút` };
      }

      return { status: 'open', label: `Đang mở · đóng lúc ${this.formatTime(todayHours.closeTime)}` };
    }

    if (now < openAt) {
      return { status: 'closed', label: `Chưa mở · mở lúc ${this.formatTime(todayHours.openTime)}` };
    }

    return { status: 'closed', label: this.getNextOpeningLabel(branch) };
  }

  private getNextOpeningLabel(branch: Branch): string {
    const weeklyHours = this.getWeeklyHours(branch);
    const today = new Date().getDay();

    for (let offset = 1; offset <= 7; offset++) {
      const day = (today + offset - 1) % 7 + 1;
      const nextHours = weeklyHours.find((hours) => hours.dayOfWeek === day && !hours.closed);
      if (nextHours) {
        const dayLabel = offset === 1 ? 'mai' : this.getDayLabel(day);
        return `Đã đóng · mở ${dayLabel} ${this.formatTime(nextHours.openTime)}`;
      }
    }

    return 'Đã đóng';
  }

  private timeToDate(time: string, baseDate: Date): Date {
    const [hour = 0, minute = 0] = time.split(':').map(Number);
    const next = new Date(baseDate);
    next.setHours(hour, minute, 0, 0);
    return next;
  }

  private formatTime(time: string): string {
    return time?.slice(0, 5) || '--:--';
  }

  private isActiveBranch(branch: Branch): boolean {
    return (branch.status ?? 'ACTIVE') === 'ACTIVE';
  }

  private branchPopup(branch: Branch): string {
    const status = this.getOperatingState(branch);

    return `
      <div class="pine-popup-card">
        <strong>${branch.name}</strong>
        <p>${branch.address || 'Chưa cập nhật địa chỉ'}</p>
        <span class="popup-status ${status.status}">${status.label}</span>
        <small>${this.getTodayHoursLabel(branch)}</small>
      </div>
    `;
  }
}
