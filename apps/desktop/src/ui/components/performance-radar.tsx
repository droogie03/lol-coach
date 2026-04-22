import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer, Tooltip,
} from 'recharts';

interface RadarData {
  farming: number;
  vision: number;
  fighting: number;
  macro: number;
  survivability: number;
}

interface Props {
  current: RadarData;
  compare?: RadarData;
  size?: number;
}

const LABELS: Record<keyof RadarData, string> = {
  farming: 'Farmeo',
  vision: 'Visión',
  fighting: 'Peleas',
  macro: 'Macro',
  survivability: 'Superv.',
};

export function PerformanceRadar({ current, compare, size = 260 }: Props) {
  const data = (Object.keys(LABELS) as Array<keyof RadarData>).map((key) => ({
    subject: LABELS[key],
    value: current[key],
    avg: compare?.[key],
  }));

  return (
    <ResponsiveContainer width="100%" height={size}>
      <RadarChart data={data} margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
        <PolarGrid stroke="#2a3040" />
        <PolarAngleAxis
          dataKey="subject"
          tick={{ fill: '#9CA3AF', fontSize: 11 }}
        />
        <Tooltip
          contentStyle={{ backgroundColor: '#111827', border: '1px solid #1f2937', borderRadius: 8, fontSize: 12 }}
          formatter={(val: number, name: string) => [val, name === 'value' ? 'Tú' : 'Media']}
        />
        {compare && (
          <Radar
            name="avg"
            dataKey="avg"
            stroke="#4B5563"
            fill="#4B5563"
            fillOpacity={0.15}
            strokeDasharray="4 4"
          />
        )}
        <Radar
          name="value"
          dataKey="value"
          stroke="#8B5CF6"
          fill="#8B5CF6"
          fillOpacity={0.25}
          strokeWidth={2}
          dot={{ r: 3, fill: '#8B5CF6' }}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
}
