// tfd/pages/dashboard-page/dashboard.page.ts
import { ChangeDetectionStrategy, Component } from '@angular/core';

// ng-gallery (v13)
import {
  Gallery,
  GalleryAutoplay,
  GalleryItemDef,
  GalleryNav,
  provideGalleryA11yOptions,
} from 'ng-gallery';

// Modelos e componentes de dashboard
import { DashboardSlide } from '../../models/dashboard.model';
import { LiteralData } from '../../components/dashboard/literal-data/literal-data';
import { CostAssistanceVsAccountabilityData } from '../../components/dashboard/cost-assistance-vs-accountability-data/cost-assistance-vs-accountability-data';

@Component({
  selector: 'app-tfd-dashboard-page',
  standalone: true,
  imports: [
    Gallery,
    GalleryItemDef,
    GalleryNav,
      GalleryAutoplay,
    LiteralData,
    CostAssistanceVsAccountabilityData,
  ],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    // Textos de acessibilidade da galeria em português
    provideGalleryA11yOptions({
      containerLabel: 'Dashboards do TFD',
      itemRoleDescription: 'dashboard',
      itemLabel: (index, total) => `Dashboard ${index + 1} de ${total}`,
      // Com autoplay, desliga os anúncios do leitor de tela a cada troca automática
      liveRegion: false,
      prevItemLabel: 'Dashboard anterior',
      nextItemLabel: 'Próximo dashboard',
      firstItemLabel: 'Primeiro dashboard',
      lastItemLabel: 'Último dashboard',
      rangeLabel: (start, end, total) => `Dashboard ${start} a ${end} de ${total}`,
    }),
  ],
})
export class DashboardPage {
  /** Intervalo da troca automática de slide (30 segundos) */
  protected readonly autoplayInterval = 30_000;

  /**
   * Slides da galeria, na ordem de exibição.
   * Para adicionar um dashboard: crie o componente em components/dashboard,
   * inclua o tipo em DashboardSlideType, coloque um item aqui e um @case no HTML.
   */
  protected readonly dashboards: DashboardSlide[] = [
    { type: 'literal-data', title: 'Indicadores do mês' },
    { type: 'cost-assistance-vs-accountability', title: 'Ajuda de custo x Prestação de contas' },
  ];
}