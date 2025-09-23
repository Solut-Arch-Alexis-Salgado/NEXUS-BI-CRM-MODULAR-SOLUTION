import { Card, Col, Row, Space, Statistic, Table, Typography } from 'antd';
import { PipelineBoard } from '../components';
import { usePipelineBoard } from '../hooks';
import { PIPELINE_STAGES } from '../types';

const stageLabel = new Map(PIPELINE_STAGES.map((stage) => [stage.status, stage.label]));

export const SalesPipelinePage = () => {
  const { columns, isLoading, summary, summaryQuery, pipelineMetrics, metricsQuery } = usePipelineBoard();

  const pipelineColumns = [
    {
      title: 'Fase',
      dataIndex: 'stage',
      key: 'stage',
      render: (stage: string) => stageLabel.get(stage) ?? stage,
    },
    {
      title: 'Lead',
      dataIndex: 'leadCount',
      key: 'leadCount',
    },
    {
      title: 'Valore',
      dataIndex: 'totalValue',
      key: 'totalValue',
      render: (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`,
    },
    {
      title: 'Probabilità',
      dataIndex: 'conversionRate',
      key: 'conversionRate',
      render: (value: number) => `${Math.round(value * 100)}%`,
    },
  ];

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Typography.Title level={3}>Sales Pipeline</Typography.Title>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={8}>
          <Card loading={summaryQuery.isLoading}>
            <Statistic
              title="Lead attivi"
              value={summary?.totalLeads ?? 0}
              suffix="lead"
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={8}>
          <Card loading={summaryQuery.isLoading}>
            <Statistic
              title="Pipeline ponderata"
              value={summary?.weightedPipeline ?? 0}
              prefix="€"
              precision={0}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={8}>
          <Card loading={summaryQuery.isLoading}>
            <Statistic
              title="Forecast 90 giorni"
              value={summary?.forecastNext90Days ?? 0}
              prefix="€"
              precision={0}
            />
          </Card>
        </Col>
      </Row>

      <PipelineBoard columns={columns} loading={isLoading} />

      <Card title="Metriche per fase">
        <Table
          dataSource={pipelineMetrics ?? []}
          loading={metricsQuery.isLoading}
          columns={pipelineColumns}
          pagination={false}
          rowKey={(record) => record.stage}
        />
      </Card>
    </Space>
  );
};
