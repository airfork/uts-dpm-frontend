import { access } from '../ui/navbar/navigation';
import { Route } from '@angular/router';
import { HomeComponent } from './home/home.component';
import { GenerateTitle, TitlePrefix } from '../shared/title-helper';
import { authGuard } from '../auth/auth.guard';
import { AutogenComponent } from './autogen/autogen.component';
import { DatagenComponent } from './datagen/datagen.component';
import { ApprovalsComponent } from './approvals/approvals.component';
import { DpmsComponent } from './dpms/dpms.component';
import { DpmPageComponent } from './dpm-page/dpm-page.component';
import { UsersListComponent } from '../users/users-list/users-list.component';
import { StaffHistoryComponent } from '../users/staff-history/staff-history.component';

export const DPM_ROUTES: Route[] = [
  {
    path: '',
    component: DpmsComponent,
    children: [
      {
        path: '',
        component: HomeComponent,
        title: TitlePrefix,
        canActivate: [authGuard],
        data: {
          allowedRoles: ['ADMIN', 'ANALYST', 'DRIVER', 'MANAGER', 'SUPERVISOR'],
        },
      },
      {
        path: 'dpm',
        component: DpmPageComponent,
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        canActivate: [authGuard],
        data: {
          allowedRoles: access.entry,
        },
      },
      {
        path: 'autogen',
        component: AutogenComponent,
        title: GenerateTitle('AutoGen'),
        canActivate: [authGuard],
        data: {
          allowedRoles: access.autogen,
        },
      },
      {
        path: 'drivers',
        component: UsersListComponent,
        title: GenerateTitle('My Drivers'),
        canActivate: [authGuard],
        data: { allowedRoles: access.drivers },
      },
      {
        path: 'drivers/:id',
        component: StaffHistoryComponent,
        title: GenerateTitle('Driver history'),
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        canActivate: [authGuard],
        data: { allowedRoles: access.drivers },
      },
      {
        path: 'datagen',
        component: DatagenComponent,
        title: GenerateTitle('Exports'),
        canActivate: [authGuard],
        data: {
          allowedRoles: access.exports,
        },
      },
      {
        path: 'approvals',
        component: ApprovalsComponent,
        title: GenerateTitle('Approvals'),
        canActivate: [authGuard],
        data: {
          allowedRoles: access.review,
        },
      },
    ],
  },
];
