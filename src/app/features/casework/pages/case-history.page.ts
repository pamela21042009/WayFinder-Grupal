import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';
import { CaseTeamService } from '../../../core/services/case-team.service';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './case-history.page.html',
  imports: [IonContent, IonIcon, RouterLink, CaseworkPageHeaderComponent],
})
export class CaseHistoryPage extends CaseworkPageState {
  private readonly caseTeam = inject(CaseTeamService);
  activities: Awaited<ReturnType<CaseTeamService['activities']>> = [];

  override ngOnInit(): void {
    super.ngOnInit();
    void this.caseTeam.activities(this.caseId).then((rows) => this.activities = rows)
      .catch((error) => this.actionError = error instanceof Error ? error.message : 'No se pudo cargar el historial.');
  }

  get teamActivities() { return this.activities; }
}
