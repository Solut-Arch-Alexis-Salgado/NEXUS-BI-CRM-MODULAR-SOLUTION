import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  List,
  Row,
  Select,
  Space,
  Statistic,
  Steps,
  Tag,
  Typography,
} from 'antd';
import type { FormListFieldData, FormListOperation } from 'antd';
import type { DefaultOptionType } from 'antd/es/select';
import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Contact, Order, Territory } from '../types';
import { useContacts, useOrders } from '../hooks';
import { useAuth } from '../context/AuthContext';
import { Api } from '../lib';
import type { OrderCreatePayload } from '../lib';

interface QuickOrderForm {
  contactId: string;
  orderDate: string;
  lines: { productId?: string; quantity?: number; unitPrice?: number }[];
  notes?: string;
}

type OrderLineForm = QuickOrderForm['lines'][number];

const productCatalog: { id: string; name: string; defaultPrice: number }[] = [
  { id: 'prod-001', name: 'Bundle Liquidi Premium', defaultPrice: 560 },
  { id: 'prod-002', name: 'Dispositivo Pro', defaultPrice: 420 },
  { id: 'prod-003', name: 'Kit Accessori', defaultPrice: 150 },
  { id: 'prod-004', name: 'Linea Starter', defaultPrice: 95 },
];

const formatContactLabel = (contact: Contact) =>
  `${contact.company ?? contact.companyName ?? contact.firstName} (${contact.territory})`;

const QUICK_ORDER_STAGES: Order['status'][] = ['DRAFT', 'CONFIRM', 'SUBMITTED'];

const QuickOrderPage = () => {
  const [form] = Form.useForm<QuickOrderForm>();
  const { contacts } = useContacts();
  const ordersQuery = useOrders();
  const { user, hasTerritoryAccess, activeTerritory } = useAuth();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const location = useLocation();
  const locationState = (location.state as { contactId?: string } | undefined) ?? {};

  const today = new Date().toISOString().slice(0, 10);

  const filteredContacts = useMemo<Contact[]>(() => {
    return contacts.filter((contact) => {
      if (!hasTerritoryAccess(contact.territory)) {
        return false;
      }
      if (activeTerritory !== 'ALL' && contact.territory !== activeTerritory) {
        return false;
      }
      if (user?.role === 'SALES_REP' && contact.ownerId !== user.id) {
        return false;
      }
      return true;
    });
  }, [contacts, hasTerritoryAccess, activeTerritory, user]);

  const contactOptions = useMemo<DefaultOptionType[]>(
    () =>
      filteredContacts.map((contact) => ({
        value: contact.id,
        label: formatContactLabel(contact),
      })),
    [filteredContacts],
  );

  const selectedContactId = Form.useWatch('contactId', form) as string | undefined;
  const orderLines = (Form.useWatch('lines', form) ?? []) as OrderLineForm[];

  const previousOrders = useMemo<Order[]>(() => {
    if (!selectedContactId) {
      return [];
    }
    return (ordersQuery.data ?? []).filter((order) => order.contactId === selectedContactId);
  }, [ordersQuery.data, selectedContactId]);

  const totalValue = useMemo<number>(
    () =>
      orderLines.reduce((sum, line) => {
        const quantity = line?.quantity ?? 0;
        const unitPrice = line?.unitPrice ?? 0;
        return sum + quantity * unitPrice;
      }, 0),
    [orderLines],
  );

  const createOrder = useMutation<Order, unknown, OrderCreatePayload>({
    mutationFn: (payload: OrderCreatePayload) => Api.createOrder(payload),
    onSuccess: (created) => {
      queryClient.setQueryData<Order[] | undefined>(
        ['orders'],
        (current) => (current ? [created, ...current] : [created]),
      );
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      message.success('Ordine inviato correttamente');
      form.setFieldsValue({ orderDate: today, lines: [], notes: '' });
    },
    onError: () => {
      message.error("Errore durante il salvataggio dell'ordine");
    },
  });

  const handleProductChange = (productId: string, index: number) => {
    const product = productCatalog.find((item) => item.id === productId);
    if (!product) {
      return;
    }
    const currentLines = [...orderLines];
    const current = currentLines[index] ?? {};
    currentLines[index] = {
      ...current,
      productId,
      unitPrice: current.unitPrice ?? product.defaultPrice,
    };
    form.setFieldsValue({ lines: currentLines });
  };

  const handleSubmit = (values: QuickOrderForm) => {
    if (!user) {
      message.error('Utente non autenticato');
      return;
    }
    if (!values.lines?.length) {
      message.warning('Aggiungi almeno una riga ordine');
      return;
    }
    const normalizedLines = values.lines
      .filter((line): line is OrderLineForm => Boolean(line?.productId && line.quantity && line.unitPrice))
      .map((line, index) => ({
        id: `tmp-line-${index}`,
        orderId: '',
        sku: line.productId!,
        name: productCatalog.find((product) => product.id === line.productId)?.name,
        quantity: line.quantity ?? 0,
        unitPrice: line.unitPrice ?? 0,
      }));

    const contact = contacts.find((item) => item.id === values.contactId);
    const fallbackTerritory: Territory | undefined =
      contact?.territory ?? (activeTerritory === 'ALL' ? user.territories[0] : activeTerritory);

    if (!fallbackTerritory) {
      message.error('Territorio non disponibile per questo ordine');
      return;
    }

    const payload: OrderCreatePayload = {
      contactId: values.contactId,
      ownerId: user.id,
      territory: fallbackTerritory,
      orderDate: values.orderDate || today,
      status: 'DRAFT',
      lines: normalizedLines,
    };

    createOrder.mutate(payload);
  };

  const quickOrderSteps = QUICK_ORDER_STAGES.map((stage) => ({ title: stage }));

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Typography.Title level={3}>Ordine rapido</Typography.Title>
      <Typography.Paragraph type="secondary">
        Crea un ordine sintetico selezionando cliente e prodotti. Il valore viene ricalcolato automaticamente.
      </Typography.Paragraph>

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={14}>
          <Card title="Dettagli ordine">
            <Form<QuickOrderForm>
              form={form}
              layout="vertical"
              initialValues={{ contactId: locationState.contactId, orderDate: today, lines: [] }}
              onFinish={handleSubmit}
            >
              <Form.Item
                name="contactId"
                label="Cliente"
                rules={[{ required: true, message: 'Seleziona un cliente' }]}
              >
                <Select
                  showSearch
                  placeholder="Seleziona cliente"
                  options={contactOptions}
                  filterOption={(input: string, option?: DefaultOptionType) => {
                    const label = option?.label?.toString().toLowerCase() ?? '';
                    return label.includes(input.toLowerCase());
                  }}
                />
              </Form.Item>

              <Form.Item
                name="orderDate"
                label="Data ordine"
                rules={[{ required: true, message: 'Inserisci la data ordine' }]}
              >
                <Input type="date" />
              </Form.Item>

              <Form.List name="lines">
                {(fields: FormListFieldData[], { add, remove }: FormListOperation) => (
                  <Space direction="vertical" style={{ width: '100%' }}>
                    {fields.map((field, index) => (
                      <Card
                        key={field.key}
                        size="small"
                        title={`Riga ${index + 1}`}
                        extra={
                          <Button type="text" icon={<MinusCircleOutlined />} onClick={() => remove(field.name)} />
                        }
                      >
                        <Form.Item
                          name={[field.name, 'productId']}
                          label="Prodotto"
                          rules={[{ required: true, message: 'Seleziona un prodotto' }]}
                        >
                          <Select
                            placeholder="Prodotto"
                            options={productCatalog.map((product) => ({
                              value: product.id,
                              label: `${product.name} (€${product.defaultPrice})`,
                            }))}
                            onChange={(value) => handleProductChange(value, index)}
                          />
                        </Form.Item>
                        <Row gutter={12}>
                          <Col span={12}>
                            <Form.Item
                              name={[field.name, 'quantity']}
                              label="Quantità"
                              rules={[{ required: true, message: 'Inserisci la quantità' }]}
                            >
                              <InputNumber min={1} style={{ width: '100%' }} />
                            </Form.Item>
                          </Col>
                          <Col span={12}>
                            <Form.Item
                              name={[field.name, 'unitPrice']}
                              label="Prezzo unitario"
                              rules={[{ required: true, message: 'Inserisci il prezzo' }]}
                            >
                              <InputNumber min={0} step={5} prefix="€" style={{ width: '100%' }} />
                            </Form.Item>
                          </Col>
                        </Row>
                      </Card>
                    ))}
                    <Button type="dashed" block icon={<PlusOutlined />} onClick={() => add()}>
                      Aggiungi prodotto
                    </Button>
                  </Space>
                )}
              </Form.List>

              <Divider orientation="left">Note</Divider>
              <Form.Item name="notes">
                <Input.TextArea rows={3} placeholder="Note interne" />
              </Form.Item>

              <Divider orientation="left">Totale</Divider>
              <Statistic value={totalValue} prefix="€" precision={0} title="Valore stimato" />

              <Space style={{ marginTop: 16 }}>
                <Button type="primary" htmlType="submit" loading={createOrder.isPending}>
                  Salva ordine
                </Button>
              </Space>
            </Form>
          </Card>
        </Col>

        <Col xs={24} lg={10}>
          <Card title="Storico">
            <List
              dataSource={previousOrders}
              locale={{ emptyText: 'Nessun ordine precedente' }}
              renderItem={(order) => {
                const currentStep = Math.max(QUICK_ORDER_STAGES.indexOf(order.status), 0);
                const isStale =
                  order.status === 'DRAFT' &&
                  new Date().getTime() - new Date(order.orderDate).getTime() > 3 * 24 * 60 * 60 * 1000;
                return (
                  <List.Item key={order.id}>
                    <Space direction="vertical" style={{ width: '100%' }}>
                      <Space>
                        <Tag color={order.status === 'SUBMITTED' ? 'green' : order.status === 'CONFIRM' ? 'blue' : 'orange'}>
                          {order.status}
                        </Tag>
                        <Typography.Text type="secondary">
                          {new Date(order.orderDate).toLocaleDateString('it-IT')} • €
                          {order.totalValue.toLocaleString('it-IT', { maximumFractionDigits: 0 })}
                        </Typography.Text>
                      </Space>
                      <Steps size="small" current={currentStep} items={quickOrderSteps} />
                      {isStale ? (
                        <Alert
                          type="warning"
                          showIcon
                          message="Promemoria"
                          description="Questo ordine è in bozza da oltre 3 giorni: contatta il cliente."
                        />
                      ) : null}
                    </Space>
                  </List.Item>
                );
              }}
            />
          </Card>
        </Col>
      </Row>
    </Space>
  );
};

export default QuickOrderPage;
