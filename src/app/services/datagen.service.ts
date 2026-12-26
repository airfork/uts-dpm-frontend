import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';
import { environment } from '../../environments/environment';
import { ReportFilter, ReportPreview } from '../models/report';

const BASE_URL = environment.baseUrl + '/datagen';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Injectable({ providedIn: 'root' })
export class DatagenService {
  private readonly http = inject(HttpClient);

  preview(filter: ReportFilter) {
    return this.http.post<ReportPreview>(BASE_URL + '/preview', filter);
  }

  download({ snapshotId, filter }: ReportPreview) {
    return this.http
      .post(BASE_URL + '/download', { snapshotId, filter }, { responseType: 'blob' })
      .pipe(
        map((file) => {
          if (!file?.size || file.type.split(';')[0] !== XLSX) throw new Error('Missing workbook');
          return file;
        })
      );
  }
}
