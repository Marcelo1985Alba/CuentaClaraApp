import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, UrlTree } from '@angular/router';
import { Observable, of } from 'rxjs';
import { map } from 'rxjs/operators';
import notify from 'devextreme/ui/notify';
import { RUTA_INICIAL } from '../../app-navigation';
import { IUserDto } from '../models/user/user-dto';
import { leerUsuarioGuardado } from './usuario-guardado';
import { SesionService } from './sesion.service';

/**
 * Guard por rol (SPEC 06, N5). Las rutas lo usan después de AuthGuardService con `data: { roles: ['Admin'] }`.
 * Sin el rol, vuelve a la pantalla inicial con un aviso. Es solo presentación: la API valida los roles (B3).
 * Si el usuario guardado no trae roles (sesión anterior al SPEC 06), espera a GET /api/Users/me.
 */
@Injectable({ providedIn: 'root' })
export class RolGuardService implements CanActivate {
  constructor(private router: Router, private sesion: SesionService) { }

  canActivate(route: ActivatedRouteSnapshot): Observable<boolean | UrlTree> {
    const requeridos: string[] = route.data?.['roles'] ?? [];
    const guardado = leerUsuarioGuardado();
    if (!guardado) {
      // Sin sesión decide AuthGuardService (redirige al login).
      return of(false);
    }
    const usuario$ = guardado.roles ? of(guardado) : this.sesion.refrescar();
    return usuario$.pipe(map((usuario) => this.decidir(usuario, requeridos)));
  }

  private decidir(usuario: IUserDto | null, requeridos: string[]): boolean | UrlTree {
    if (!usuario) {
      return false;
    }
    const roles = usuario.roles ?? [];
    if (requeridos.length === 0 || requeridos.some((rol) => roles.includes(rol))) {
      return true;
    }
    notify({ message: $localize`No tenés permiso para ver esa pantalla.`, type: 'warning', displayTime: 4000 });
    return this.router.parseUrl(RUTA_INICIAL);
  }
}
