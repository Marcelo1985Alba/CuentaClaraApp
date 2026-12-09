import { NgModule, Pipe, PipeTransform } from '@angular/core';
import { CategoriaConcepto, FormatoArchivo, Procesadora, TipoCategoria } from './liquidaciones.models';
import { etiquetaCategoria, etiquetaFormato, etiquetaTipo, nombreProcesadora } from './categorias';
import { formatFecha, formatFechaHora, formatImporte } from './liquidaciones.formato';

// Pipes de presentación de las pantallas de liquidaciones (SPEC 03).

@Pipe({ name: 'ccImporte' })
export class ImportePipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return formatImporte(value);
  }
}

@Pipe({ name: 'ccFecha' })
export class FechaPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatFecha(value);
  }
}

@Pipe({ name: 'ccFechaHora' })
export class FechaHoraPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatFechaHora(value);
  }
}

@Pipe({ name: 'ccCategoria' })
export class CategoriaPipe implements PipeTransform {
  transform(value: CategoriaConcepto | null | undefined): string {
    return etiquetaCategoria(value);
  }
}

@Pipe({ name: 'ccTipoCategoria' })
export class TipoCategoriaPipe implements PipeTransform {
  transform(value: TipoCategoria | null | undefined): string {
    return etiquetaTipo(value);
  }
}

@Pipe({ name: 'ccProcesadora' })
export class ProcesadoraPipe implements PipeTransform {
  transform(value: Procesadora | null | undefined): string {
    return nombreProcesadora(value);
  }
}

@Pipe({ name: 'ccFormatoArchivo' })
export class FormatoArchivoPipe implements PipeTransform {
  transform(value: FormatoArchivo | null | undefined): string {
    return etiquetaFormato(value);
  }
}

const PIPES = [ImportePipe, FechaPipe, FechaHoraPipe, CategoriaPipe, TipoCategoriaPipe, ProcesadoraPipe, FormatoArchivoPipe];

@NgModule({
  declarations: PIPES,
  exports: PIPES,
})
export class LiquidacionesPipesModule { }
