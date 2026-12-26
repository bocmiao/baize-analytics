import type { BaizeDatabase } from '../db/database.js';
import type {
  FunnelDefinition,
  FunnelResult,
  FunnelStep,
  GoalDefinition,
  GoalMetricItem,
  JourneyTransition,
  RetentionCohortRow,
} from '../../shared/types.js';
import type { EventRow } from './analytics.js';
import { formatCivilDate } from '../utils/parser.js';

function matchesGoalOrStep(
  row: EventRow,
  type: 'pageview' | 'event',
  matchValue: string,
): boolean {
  if (type === 'pageview') {
    if (row.event_type !== 'pageview') return false;
    if (matchValue.endsWith('*')) {
      return row.path.startsWith(matchValue.slice(0, -1));
    }
    return row.path === matchValue;
  }
  return row.event_type === 'event' && row.event_name === matchValue;
}

export class ConversionService {
  constructor(private readonly db: BaizeDatabase) {}

  listGoals(siteId: string): GoalDefinition[] {
    return this.db
      .all<{ id: string; site_id: string; name: string; type: 'pageview' | 'event'; match_value: string; created_at: number }>(
        'SELECT * FROM goals WHERE site_id = ? ORDER BY created_at DESC',
        siteId,
      )
      .map((r) => ({
        id: r.id,
        siteId: r.site_id,
        name: r.name,
        type: r.type,
        matchValue: r.match_value,
        createdAt: new Date(r.created_at).toISOString(),
      }));
  }

  evaluateGoals(siteId: string, rows: EventRow[], totalSessions: number): GoalMetricItem[] {
    const goals = this.listGoals(siteId);
    return goals.map((goal) => {
      let conversions = 0;
      const converters = new Set<string>();
      const channelCounts = new Map<string, number>();
      for (const r of rows) {
        if (matchesGoalOrStep(r, goal.type, goal.matchValue)) {
          conversions++;
          converters.add(r.visitor_hash);
          const ch = r.channel || 'direct';
          channelCounts.set(ch, (channelCounts.get(ch) ?? 0) + 1);
        }
      }
      const byChannel = [...channelCounts.entries()]
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5)
        .map(([channel, cnt]) => ({
          channel,
          conversions: cnt,
          share: conversions > 0 ? Number(((cnt / conversions) * 100).toFixed(1)) : 0,
        }));

      return {
        id: goal.id,
        name: goal.name,
        type: goal.type,
        matchValue: goal.matchValue,
        conversions,
        uniqueConverters: converters.size,
        conversionRate:
          totalSessions > 0 ? Number(((converters.size / totalSessions) * 100).toFixed(2)) : 0,
        byChannel,
      };
    });
  }

  listFunnels(siteId: string): FunnelDefinition[] {
    return this.db
      .all<{ id: string; site_id: string; name: string; steps_json: string; created_at: number }>(
        'SELECT * FROM funnels WHERE site_id = ? ORDER BY created_at DESC',
        siteId,
      )
      .map((r) => ({
        id: r.id,
        siteId: r.site_id,
        name: r.name,
        steps: JSON.parse(r.steps_json || '[]') as FunnelStep[],
        createdAt: new Date(r.created_at).toISOString(),
      }));
  }

  evaluateFunnels(siteId: string, rows: EventRow[]): FunnelResult[] {
    const funnels = this.listFunnels(siteId);
    const byVisitor = new Map<string, EventRow[]>();
    for (const r of rows) {
      if (r.event_type !== 'pageview' && r.event_type !== 'event') continue;
      const list = byVisitor.get(r.visitor_hash) ?? [];
      list.push(r);
      byVisitor.set(r.visitor_hash, list);
    }

    return funnels.map((funnel) => {
      const stepCounts = funnel.steps.map(() => 0);

      for (const events of byVisitor.values()) {
        let cursor = 0;
        for (let stepIdx = 0; stepIdx < funnel.steps.length; stepIdx++) {
          const step = funnel.steps[stepIdx];
          let foundIdx = -1;
          for (let i = cursor; i < events.length; i++) {
            if (matchesGoalOrStep(events[i], step.type, step.matchValue)) {
              foundIdx = i;
              break;
            }
          }
          if (foundIdx === -1) break;
          stepCounts[stepIdx]++;
          cursor = foundIdx + 1;
        }
      }

      const firstCount = stepCounts[0] ?? 0;
      const steps = funnel.steps.map((step, idx) => {
        const visitors = stepCounts[idx] ?? 0;
        const prev = idx === 0 ? visitors : stepCounts[idx - 1] ?? 0;
        return {
          label: step.label,
          type: step.type,
          matchValue: step.matchValue,
          visitors,
          stepRate: prev > 0 ? Number(((visitors / prev) * 100).toFixed(1)) : 0,
          overallRate: firstCount > 0 ? Number(((visitors / firstCount) * 100).toFixed(1)) : 0,
          dropoff: idx === 0 ? 0 : Math.max(0, prev - visitors),
        };
      });

      const lastCount = stepCounts[stepCounts.length - 1] ?? 0;
      return {
        id: funnel.id,
        name: funnel.name,
        steps,
        overallConversionRate:
          firstCount > 0 ? Number(((lastCount / firstCount) * 100).toFixed(1)) : 0,
      };
    });
  }

  evaluateEvents(rows: EventRow[], timezone = 'Asia/Shanghai') {
    const eventsMap = new Map<
      string,
      {
        name: string;
        count: number;
        visitors: Set<string>;
        byDay: Map<string, number>;
        properties: Map<string, Map<string, number>>;
      }
    >();

    for (const r of rows) {
      if (r.event_type !== 'event' || !r.event_name) continue;
      let item = eventsMap.get(r.event_name);
      if (!item) {
        item = {
          name: r.event_name,
          count: 0,
          visitors: new Set(),
          byDay: new Map(),
          properties: new Map(),
        };
        eventsMap.set(r.event_name, item);
      }
      item.count++;
      item.visitors.add(r.visitor_hash);
      const day = formatCivilDate(r.ts, timezone);
      item.byDay.set(day, (item.byDay.get(day) ?? 0) + 1);
      try {
        const props = JSON.parse(r.props_json || '{}') as Record<string, unknown>;
        for (const [k, v] of Object.entries(props)) {
          const valMap = item.properties.get(k) ?? new Map<string, number>();
          const str = String(v);
          valMap.set(str, (valMap.get(str) ?? 0) + 1);
          item.properties.set(k, valMap);
        }
      } catch {}
    }

    const totalCount = [...eventsMap.values()].reduce((acc, e) => acc + e.count, 0);
    return [...eventsMap.values()]
      .sort((a, b) => b.count - a.count)
      .map((item) => ({
        name: item.name,
        count: item.count,
        visitors: item.visitors.size,
        share: totalCount > 0 ? Number(((item.count / totalCount) * 100).toFixed(1)) : 0,
        trend: [...item.byDay.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([day, count]) => ({ day: day.slice(5), count })),
        properties: [...item.properties.entries()].map(([key, values]) => ({
          key,
          topValues: [...values.entries()]
            .sort(([, a], [, b]) => b - a)
            .slice(0, 8)
            .map(([value, count]) => ({ value, count })),
        })),
      }));
  }

  evaluateRetention(rows: EventRow[], timezone: string, maxDays = 7): RetentionCohortRow[] {
    const visitorDays = new Map<string, Set<string>>();
    for (const r of rows) {
      if (r.event_type !== 'pageview' && r.event_type !== 'event') continue;
      const day = formatCivilDate(r.ts, timezone);
      const set = visitorDays.get(r.visitor_hash) ?? new Set();
      set.add(day);
      visitorDays.set(r.visitor_hash, set);
    }

    const cohorts = new Map<string, Set<string>>();
    for (const [visitor, days] of visitorDays.entries()) {
      const sorted = [...days].sort();
      const firstDay = sorted[0];
      if (!firstDay) continue;
      const group = cohorts.get(firstDay) ?? new Set();
      group.add(visitor);
      cohorts.set(firstDay, group);
    }

    const shiftDate = (day: string, offset: number): string => {
      const d = new Date(`${day}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + offset);
      return d.toISOString().slice(0, 10);
    };

    const sortedDates = [...cohorts.keys()].sort().slice(-14);
    const today = formatCivilDate(Date.now(), timezone);

    return sortedDates.map((cohortDate) => {
      const members = cohorts.get(cohortDate)!;
      const cohortSize = members.size;
      const periods: { offset: number; retained: number; rate: number }[] = [];
      for (let offset = 0; offset <= maxDays; offset++) {
        const targetDay = shiftDate(cohortDate, offset);
        if (targetDay > today) break;
        let retained = 0;
        for (const v of members) {
          if (visitorDays.get(v)?.has(targetDay)) retained++;
        }
        periods.push({
          offset,
          retained,
          rate: cohortSize > 0 ? Number(((retained / cohortSize) * 100).toFixed(1)) : 0,
        });
      }
      return { cohortDate, cohortSize, periods };
    });
  }

  evaluateJourneys(rows: EventRow[], limit = 25): JourneyTransition[] {
    const bySession = new Map<string, string[]>();
    for (const r of rows) {
      if (r.event_type !== 'pageview') continue;
      const list = bySession.get(r.session_id) ?? [];
      if (list[list.length - 1] !== r.path) {
        list.push(r.path);
      }
      bySession.set(r.session_id, list);
    }

    const edgeCounts = new Map<string, number>();
    let totalTransitions = 0;
    for (const paths of bySession.values()) {
      for (let i = 0; i < paths.length - 1; i++) {
        const key = `${paths[i]}\u0000${paths[i + 1]}`;
        edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
        totalTransitions++;
      }
    }

    return [...edgeCounts.entries()]
      .sort(([, a], [, b]) => b - a)
      .slice(0, limit)
      .map(([key, count]) => {
        const [source, target] = key.split('\u0000');
        return {
          source,
          target,
          count,
          share: totalTransitions > 0 ? Number(((count / totalTransitions) * 100).toFixed(1)) : 0,
        };
      });
  }
}
