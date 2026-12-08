import { CommonModule } from '@angular/common';
import {
  AfterViewInit, Component, ElementRef, Input, NgModule, NgZone, OnDestroy,
} from '@angular/core';
import {
  DxTextAreaModule,
  DxToolbarModule,
  DxButtonModule,
  DxValidationGroupModule,
  DxValidatorModule,
  DxScrollViewModule
} from 'devextreme-angular';
import { Notes, Note } from 'src/app/types/notes';

import { listStagger, whenVisible } from 'src/app/core/motion/animations';

@Component({
  selector: 'card-notes',
  templateUrl: './card-notes.component.html',
  styleUrls: ['./card-notes.component.scss'],
  animations: [listStagger],
})
export class CardNotesComponent implements AfterViewInit, OnDestroy {
  @Input() user: string;

  @Input() items: Notes;

  nodeText = '';

  addText = $localize`Agregar`;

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

  add = (e) => {
    if (!e.validationGroup.validate().isValid) {
      return;
    }

    const newNote: Note = {
      manager: this.user,
      date: new Date(),
      text: this.nodeText,
    };

    this.items.push(newNote);

    e.validationGroup.reset();
  };
}

@NgModule({
  imports: [
    DxTextAreaModule,
    DxToolbarModule,
    DxButtonModule,
    DxValidationGroupModule,
    DxValidatorModule,
    DxScrollViewModule,
    CommonModule,
  ],
  declarations: [CardNotesComponent],
  exports: [CardNotesComponent],
})
export class CardNotesModule { }
