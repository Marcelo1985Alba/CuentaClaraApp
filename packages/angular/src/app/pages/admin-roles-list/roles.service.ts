import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { IApiResponseData } from 'src/app/core/models/response/response';
import { IRoleDTO } from 'src/app/core/models/role/role-dto';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class RolesService {
  private readonly apiUrl = `${environment.apiUrl}/api/Roles`;

  constructor(private http: HttpClient) { }

  getRoles(){
    return this.http.get<IApiResponseData<IRoleDTO[]>>(this.apiUrl);
  }

  createRole(role: IRoleDTO) {
    return this.http.post<IRoleDTO>(this.apiUrl, role);
  }
}
