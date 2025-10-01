import { Card, Space, Typography } from 'antd';
import type { CohortRetentionRow } from '../../types';
import CohortHeatmap from './CohortHeatmap';

interface CohortPanelProps {
  data: CohortRetentionRow[];
  loading?: boolean;
}

const CohortPanel = ({ data, loading }: CohortPanelProps) => (
  <Card title="Cohort retention" loading={loading}>
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Typography.Text type="secondary">
        Evoluzione della retention settimanale su 12 periodi.
      </Typography.Text>
      <CohortHeatmap data={data} />
    </Space>
  </Card>
);

export default CohortPanel;
