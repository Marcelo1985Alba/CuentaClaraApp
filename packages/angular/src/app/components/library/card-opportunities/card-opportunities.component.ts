import {
  AfterViewInit, Component, ElementRef, Input, NgModule, NgZone, OnDestroy, OnChanges, SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  DxButtonModule,
  DxLoadPanelModule,
} from 'devextreme-angular';
import notify from 'devextreme/ui/notify';
import { Opportunity } from 'src/app/types/opportunities';
import { OpportunityTileModule } from 'src/app/components/utils/opportunity-tile/opportunity-tile.component';

import { listStagger, whenVisible } from 'src/app/core/motion/animations';

@Component({
  selector: 'card-opportunities',
  templateUrl: './card-opportunities.component.html',
  styleUrls: ['./card-opportunities.component.scss'],
  animations: [listStagger],
})
export class CardOpportunitiesComponent implements OnChanges, AfterViewInit, OnDestroy {
  @Input() openedOpportunities: Opportunity[];

  @Input() closedOpportunities: Opportunity[];

  isLoading = true;

  /** Los ítems se pintan cuando la lista se ve (dx-tab-panel crea las pestañas ocultas): así se ve listStagger. */
  shown = false;

  private stopObserving?: () => void;

  constructor(private host: ElementRef<HTMLElement>, private zone: NgZone) {}

  ngAfterViewInit(): void {
    this.stopObserving = whenVisible(this.host.nativeElement, () => this.zone.run(() => { this.shown = true; }));
  }

  ngOnDestroy(): void {
    this.stopObserving?.();
  }

  ngOnChanges(changes: SimpleChanges) {
    const isLoadActive = !changes.openedOpportunities?.currentValue;
    const isLoadClosed = !changes.closedOpportunities?.currentValue;

    this.isLoading = isLoadActive || isLoadClosed;
  }
}

@NgModule({
  imports: [
    DxButtonModule,
    DxLoadPanelModule,
    OpportunityTileModule,

    CommonModule,
  ],
  declarations: [CardOpportunitiesComponent],
  exports: [CardOpportunitiesComponent],
})
export class CardOpportunitiesModule { }
