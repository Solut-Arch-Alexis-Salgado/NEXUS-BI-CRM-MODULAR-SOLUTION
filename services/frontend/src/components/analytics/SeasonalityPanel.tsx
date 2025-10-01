import { Card, Space, Typography } from 'antd';
import type { SeasonalityEntry, TerritoryFilter } from '../../types';
import SeasonalityHeatmap from './SeasonalityHeatmap';
import SeasonalityTable from './SeasonalityTable';

interface SeasonalityPanelProps {
  data: SeasonalityEntry[];
  loading?: boolean;
  territory: TerritoryFilter;
}

const SeasonalityPanel = ({ data, loading, territory }: SeasonalityPanelProps) => {
  const territoryLabel = territory === 'ALL' ? 'tutti i territori' : `territorio ${territory}`;

  return (
    <Card title="Stagionalità" loading={loading}>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Typography.Text type="secondary">
          Coefficienti e volatilità per {territoryLabel}.
        </Typography.Text>
        <SeasonalityHeatmap data={data} />
        <SeasonalityTable data={data} loading={loading} />
      </Space>
    </Card>
  );
};

export default SeasonalityPanel;
