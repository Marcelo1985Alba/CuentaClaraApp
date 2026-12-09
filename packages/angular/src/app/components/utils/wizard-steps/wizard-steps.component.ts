import { Component, Input, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Indicador de pasos de un asistente (SPEC 03, P2). DevExtreme 24.2.5 no trae Stepper.
 * Solo informa: el paso actual lleva aria-current="step" y los anteriores quedan marcados como completados.
 * Los estilos están en theme/styles/_liquidaciones.scss (globales, por el budget por componente).
 */
@Component({
  selector: 'wizard-steps',
  templateUrl: './wizard-steps.component.html',
})
export class WizardStepsComponent {
  /** Etiquetas de los pasos, ya traducidas. */
  @Input() pasos: string[] = [];

  /** Índice del paso actual, desde 0. */
  @Input() actual = 0;

  @Input() ariaLabel = $localize`Pasos del asistente`;
}

@NgModule({
  imports: [CommonModule],
  declarations: [WizardStepsComponent],
  exports: [WizardStepsComponent],
})
export class WizardStepsModule { }
