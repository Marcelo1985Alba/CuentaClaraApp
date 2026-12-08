import {
  Component,
  NgModule,
  Output,
  Input,
  EventEmitter, HostBinding, ElementRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  DxButtonModule,
} from 'devextreme-angular';
import { DxButtonTypes } from 'devextreme-angular/ui/button';
import {DataService, ScreenService} from 'src/app/services';
import { MorphService } from 'src/app/core/motion/morph.service';

@Component({
  selector: 'right-side-panel',
  templateUrl: './right-side-panel.component.html',
  styleUrls: ['./right-side-panel.component.scss'],
  providers: [DataService],
})
export class RightSidePanelComponent {
  @Input() isOpened = false;

  @Input() showOpenButton = true;

  @Input() title = '';

  @Output() openedChange = new EventEmitter<boolean>();

  @HostBinding('class.overlapping') get overlapping() { return !this.isLarge; };

  @HostBinding('class.closed-state-hidden') get closedStateHidden() { return !this.showOpenButton; };

  @HostBinding('class.open') get open() { return this.isOpened; };

  isLarge = this.screen.sizes['screen-large'];

  constructor(protected screen: ScreenService, private morph: MorphService, private host: ElementRef<HTMLElement>) {
    screen.screenChanged.subscribe(({isLarge, isXLarge}) => {
      this.isLarge = isLarge || isXLarge;
    });
  }


  // Morph (SPEC 02, M4 a): al abrir, el botón se estira hasta convertirse en el panel de la agenda.
  toggleOpen = (e?: DxButtonTypes.ClickEvent) => {
    const toggle = () => {
      this.isOpened = !this.isOpened;
      this.openedChange.emit(this.isOpened);
    };

    if (this.isOpened) {
      toggle();
      return;
    }
    this.morph.run(e?.element, toggle, () => this.host.nativeElement.querySelector('.right-side-panel'));
  };
}

@NgModule({
  imports: [
    DxButtonModule,
    CommonModule,
  ],
  declarations: [RightSidePanelComponent],
  exports: [RightSidePanelComponent],
})
export class RightSidePanelModule { }
