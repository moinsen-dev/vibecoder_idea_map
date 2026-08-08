import { Activity, Globe2, Lightbulb } from 'lucide-react';
import type { Metrics as MetricsType } from '../types';

interface MetricsProps { metrics: MetricsType }

const format = new Intl.NumberFormat('en-US');

export function Metrics({ metrics }: MetricsProps) {
  const items = [
    { label: 'ideas', value: metrics.totalIdeas, Icon: Lightbulb },
    { label: 'countries', value: metrics.representedCountries, Icon: Globe2 },
    { label: 'today', value: metrics.ideasToday, Icon: Activity },
  ];
  return (
    <section className="metrics" aria-label="Idea Map statistics">
      {items.map(({ label, value, Icon }) => (
        <div className={`metric metric-${label}`} key={label}>
          <Icon aria-hidden="true" />
          <strong>{format.format(value)}</strong>
          <span>{label}</span>
        </div>
      ))}
    </section>
  );
}
