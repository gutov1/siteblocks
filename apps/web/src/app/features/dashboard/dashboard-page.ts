import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-dashboard-page',
  templateUrl: './dashboard-page.html',
})
export class DashboardPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;

  /** computed пересчитывается автоматически, если у пользователя сменится тариф. */
  protected readonly siteLimit = computed(() => {
    const max = this.user()?.plan.maxSites;
    return max === null || max === undefined ? 'без ограничений' : `до ${max}`;
  });

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
