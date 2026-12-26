import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessTokenService } from '../auth/access-token.service.js';
import { CatalogRepository, searchTerms } from '../catalog/catalog.repository.js';
import type { ElectiveType, SemesterView } from '../catalog/catalog.types.js';
import { PlannerService } from '../planner/planner.service.js';
import { bandRanges, busySlots, groupTerm, parseBlock, type BusySlot } from './offer-search-rules.js';
import type { OfferSearchQuery, SearchType } from './offer-search.dto.js';
import { OfferSearchRepository, type OfferFilters } from './offer-search.repository.js';
import type { OfferSearchResult } from './offer-search.types.js';
import { decodeCursor, encodeCursor, fingerprint } from './search-cursor.js';

const DEFAULT_LIMIT = 30;
// En la base, una obligatoria es NINGUNA; sin registrar es NULL y no cumple ningún tipo.
const ELECTIVE_TYPE: Record<SearchType, ElectiveType> = {
  OBLIGATORIA: 'NINGUNA', INTRINSECA: 'INTRINSECA', EXTRINSECA: 'EXTRINSECA', PROPEDEUTICA: 'PROPEDEUTICA',
};
const sorted = <T>(list: T[] | undefined): T[] | undefined => list === undefined ? undefined : [...list].sort();

/** Búsqueda de la oferta (HOR-02, RF-2.1). */
@Injectable()
export class OfferSearchService {
  constructor(
    private readonly offer: OfferSearchRepository,
    private readonly catalog: CatalogRepository,
    private readonly planner: PlannerService,
    private readonly tokens: AccessTokenService,
  ) {}

  /** El orden de los rechazos es 401, 404 y 400, para no revelar nada de un horario ajeno (D061). */
  async search(query: OfferSearchQuery, authorization: string | undefined): Promise<OfferSearchResult> {
    const user = query.scheduleId === undefined ? null : await this.tokens.authenticate(authorization);
    const semester = query.semesterId
      ? await this.catalog.findSemester(query.semesterId)
      : await this.catalog.activeSemester();
    if (!semester) throw new NotFoundException(query.semesterId ? 'Semestre no encontrado' : 'No hay un semestre activo');
    const busy = await this.occupied(query, semester, user?.id);
    if (query.type && query.studyPlanId === undefined) {
      throw new BadRequestException('El filtro por tipo necesita un plan de estudios');
    }

    const filters: OfferFilters = {
      semesterId: semester.id,
      terms: searchTerms(query.q),
      studyPlanIds: sorted(query.studyPlanId?.map(Number)),
      electiveType: query.type && ELECTIVE_TYPE[query.type],
      campusIds: sorted(query.campusId?.map(Number)),
      days: sorted(query.days?.map(Number)),
      ranges: query.bands && bandRanges(query.bands),
      teacherTerms: searchTerms(query.teacher),
      group: query.group === undefined ? undefined : groupTerm(query.group),
      faculty: query.faculty,
      busy,
    };
    // La huella lleva lo que se pidió del horario, no su contenido.
    const print = fingerprint({ ...filters, busy: undefined, scheduleId: query.scheduleId,
      groupIds: sorted(query.groupIds), blocks: sorted(query.blocks) });
    const after = query.cursor === undefined ? null : decodeCursor(query.cursor, print);
    if (query.cursor !== undefined && !after) {
      throw new BadRequestException('El cursor no corresponde a esta búsqueda');
    }

    const page = await this.offer.search(filters, after, query.limit ?? DEFAULT_LIMIT);
    const last = page.subjects.at(-1);
    return {
      semester,
      totals: page.totals,
      nextCursor: page.hasMore && last ? encodeCursor(print, last.position) : null,
      items: page.subjects.map(({ subject, groups }) => ({ ...subject, groups })),
    };
  }

  /** Tramos del horario contra el que se buscan cruces; undefined si no se pidió compatibilidad. */
  private async occupied(query: OfferSearchQuery, semester: SemesterView, userId: string | undefined):
    Promise<BusySlot[] | undefined> {
    const guest = query.groupIds !== undefined || query.blocks !== undefined;
    if (query.scheduleId === undefined && !guest) return undefined;
    if (query.scheduleId !== undefined && guest) {
      throw new BadRequestException('Usa scheduleId o groupIds y blocks, no ambos');
    }
    const schedule = query.scheduleId === undefined
      ? await this.planner.guestOccupation({ semesterId: semester.id, groupIds: (query.groupIds ?? []).map(Number),
          blocks: (query.blocks ?? []).map(parseBlock) })
      : await this.planner.occupation(userId!, query.scheduleId);
    if (schedule.semesterId !== semester.id || schedule.groups.some((group) => group.semesterId !== semester.id)) {
      throw new BadRequestException('El horario no es del semestre buscado');
    }
    return busySlots(schedule);
  }
}
