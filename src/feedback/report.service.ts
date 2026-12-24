import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { RateLimited } from '../auth/rate-limit.js';
import { searchTerms } from '../catalog/catalog.repository.js';
import type { ChangeStatusDto, CreateReportDto, ReportInboxQuery, ReportPageQuery } from './report.dto.js';
import { REPORTS_PER_DAY, statusConflict } from './report-rules.js';
import { ReportRepository } from './report.repository.js';
import type { AdminReport, AdminReportDetail, OwnReport, ReportPage } from './report.types.js';

const DEFAULT_LIMIT = 20;
const BROWSER_MAX_LENGTH = 300;
const CONFLICTS = {
  NOT_IN_ACTIVE_OFFER: 'Lo que reportas ya no está en la oferta del semestre activo. Vuelve a cargar la página.',
  REPORT_CHANGED: 'Otro administrador cambió este reporte. Vuelve a abrirlo antes de guardar.',
  REPORT_STATUS_UNCHANGED: 'El reporte ya está en ese estado.',
};
const conflict = (code: keyof typeof CONFLICTS) =>
  new ConflictException({ statusCode: 409, error: 'Conflict', code, message: CONFLICTS[code] });
const notFound = () => new NotFoundException('Reporte no encontrado');

export class ReportLimitReached extends RateLimited {
  constructor(retryAfter: number) {
    const hours = Math.ceil(retryAfter / 3600);
    super(retryAfter, 'REPORT_LIMIT_REACHED',
      `Ya enviaste ${REPORTS_PER_DAY} reportes en 24 horas. Podrás enviar otro en ${hours} ${hours === 1 ? 'hora' : 'horas'}.`);
  }
}

/** Lista explícita: un campo nuevo del administrador no llega por descuido a quien reportó (R052). */
const ownView = ({ id, type, description, target, status, createdAt, note, updatedAt }: AdminReport): OwnReport =>
  ({ id, type, description, target, status, createdAt, note, updatedAt });

@Injectable()
export class ReportService {
  constructor(private readonly reports: ReportRepository) {}

  async create(userId: string, input: CreateReportDto, browser: string): Promise<OwnReport> {
    const { type, description, context, session } = input;
    // Un null explícito es lo mismo que no indicarlo.
    const subjectId = input.subjectId ?? null;
    const groupId = input.groupId ?? null;
    if (subjectId !== null && groupId !== null) throw new BadRequestException('Reporta una asignatura o un grupo, no ambos');
    if (session && groupId === null) throw new BadRequestException('Para reportar una sesión indica su grupo');
    const id = await this.reports.transaction(async (tx) => {
      const wait = await this.reports.waitFor(tx, userId);
      if (wait > 0) throw new ReportLimitReached(wait);
      const target = groupId !== null ? await this.reports.groupTarget(tx, groupId, session ?? undefined)
        : subjectId !== null ? await this.reports.subjectTarget(tx, subjectId) : null;
      if (!target && (groupId !== null || subjectId !== null)) throw conflict('NOT_IN_ACTIVE_OFFER');
      return this.reports.insert(tx, { userId, type, description, target, context: {
        path: context.path, appVersion: context.appVersion, browser: browser.slice(0, BROWSER_MAX_LENGTH),
        screen: { width: context.screen.width, height: context.screen.height } } });
    });
    return this.ownDetail(userId, id);
  }

  async own(userId: string, { cursor, limit }: ReportPageQuery): Promise<ReportPage<OwnReport>> {
    const page = await this.reports.list({ userId }, cursor, limit ?? DEFAULT_LIMIT);
    return { ...page, items: page.items.map(ownView) };
  }

  /** Uno ajeno responde igual que uno inexistente (R052). */
  async ownDetail(userId: string, id: number): Promise<OwnReport> {
    return ownView(await this.one({ userId, id }));
  }

  inbox({ status, type, subject, cursor, limit }: ReportInboxQuery): Promise<ReportPage<AdminReport>> {
    return this.reports.list({ status, type, subjectTerms: searchTerms(subject) }, cursor, limit ?? DEFAULT_LIMIT);
  }

  async detail(id: number): Promise<AdminReportDetail> {
    return { ...await this.one({ id }), events: await this.reports.events(id) };
  }

  async changeStatus(actorId: string, id: number, { status, note, version }: ChangeStatusDto): Promise<AdminReportDetail> {
    await this.reports.transaction(async (tx) => {
      const current = Number.isSafeInteger(id) ? await this.reports.lock(tx, id) : null;
      if (!current) throw notFound();
      const problem = statusConflict(current, { status, version });
      if (problem) throw conflict(problem);
      await this.reports.changeStatus(tx, id, { from: current.status, to: status, note, actorId });
    });
    return this.detail(id);
  }

  private async one(filters: { userId?: string; id: number }): Promise<AdminReport> {
    const [report] = Number.isSafeInteger(filters.id) ? (await this.reports.list(filters, undefined, 1)).items : [];
    if (!report) throw notFound();
    return report;
  }
}
