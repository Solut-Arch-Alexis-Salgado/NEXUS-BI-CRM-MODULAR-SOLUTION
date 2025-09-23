import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';
import {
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
  Typography,
} from 'antd';
import type { FormListFieldData, FormListOperation } from 'antd';
import type { DefaultOptionType } from 'antd/es/select';
import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Contact, Order } from '../types';
import { useContacts, useOrders } from '../hooks';
import { useAuth } from '../context/AuthContext';
import { Api } from '../lib';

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
  `${contact.companyName ?? contact.firstName} (${contact.territory})`;

export const QuickOrderPage = () => {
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
    return contacts.filter((contact: Contact) => {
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
    [filteredContacts]
  );

  const selectedContactId = Form.useWatch('contactId', form) as string | undefined;
  const orderLines = (Form.useWatch('lines', form) ?? []) as OrderLineForm[];

  const previousOrders = useMemo<Order[]>(() => {
    if (!selectedContactId) {
      return [];
    }
    return (ordersQuery.data ?? []).filter((order: Order) => order.contactId === selectedContactId);
  }, [ordersQuery.data, selectedContactId]);

  const totalValue = useMemo<number>(
    () =>
      orderLines.reduce((sum: number, line) => {
        const quantity = line?.quantity ?? 0;
        const unitPrice = line?.unitPrice ?? 0;
        return sum + quantity * unitPrice;
      }, 0),
    [orderLines]
  );

  const createOrder = useMutation<Order, unknown, Partial<Order>>({
    mutationFn: (payload: Partial<Order>) => Api.createOrder(payload),
    onSuccess: (created: Order) => {
      queryClient.setQueryData<Order[] | undefined>(
        ['orders'],
        (current: Order[] | undefined) => (current ? [created, ...current] : [created])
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
        product_uuid: line.productId!,
        quantity: line.quantity ?? 0,
        unitPrice: line.unitPrice ?? 0,
      }));

    const payload: Partial<Order> = {
      contactId: values.contactId,
      ownerId: user.id,
      orderDate: values.orderDate || today,
      status: 'CREATED',
      lines: normalizedLines,
      totalValue,
    };

    createOrder.mutate(payload);
  };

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

              <Form.Item name="notes" label="Note interne">
                <Input.TextArea rows={3} placeholder="Aggiungi eventuali note operative" />
              </Form.Item>

              <Divider orientation="left">Righe ordine</Divider>

              <Form.List name="lines">
                {(fields: FormListFieldData[], operations: FormListOperation) => (
                  <Space direction="vertical" style={{ width: '100%' }} size="large">
                    {fields.map((field: FormListFieldData, index: number) => (
                      <Card
                        key={field.key}
                        size="small"
                        title={`Riga ${index + 1}`}
                        extra={
                          <Button
                            type="link"
                            danger
                            icon={<MinusCircleOutlined />}
                            onClick={() => operations.remove(field.name)}
                          >
                            Rimuovi
                          </Button>
                        }
                      >
                        <Row gutter={16}>
                          <Col xs={24} md={12}>
                            <Form.Item
                              {...field}
                              name={[field.name, 'productId']}
                              label="Prodotto"
                              rules={[{ required: true, message: 'Seleziona un prodotto' }]}
                            >
                              <Select
                                placeholder="Seleziona prodotto"
                                options={productCatalog.map((product) => ({
                                  value: product.id,
                                  label: `${product.name} (€${product.defaultPrice})`,
                                }))}
                                onChange={(value: string) => handleProductChange(value, index)}
                              />
                            </Form.Item>
                          </Col>
                          <Col xs={12} md={6}>
                            <Form.Item
                              {...field}
                              name={[field.name, 'quantity']}
                              label="Quantità"
                              rules={[{ required: true, message: 'Inserisci la quantità' }]}
                            >
                              <InputNumber min={1} style={{ width: '100%' }} />
                            </Form.Item>
                          </Col>
                          <Col xs={12} md={6}>
                            <Form.Item
                              {...field}
                              name={[field.name, 'unitPrice']}
                              label="Prezzo unitario (€)"
                              rules={[{ required: true, message: 'Inserisci il prezzo unitario' }]}
                            >
                              <InputNumber min={0} step={10} style={{ width: '100%' }} />
                            </Form.Item>
                          </Col>
                        </Row>
                      </Card>
                    ))}

                    <Button type="dashed" icon={<PlusOutlined />} onClick={() => operations.add({})} style={{ width: '100%' }}>
                      Aggiungi riga ordine
                    </Button>
                  </Space>
                )}
              </Form.List>

              <Divider />

              <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                <Typography.Text type="secondary">Totale ordine</Typography.Text>
                <Typography.Title level={4} style={{ margin: 0 }}>
                  €{totalValue.toLocaleString('it-IT', { maximumFractionDigits: 0 })}
                </Typography.Title>
              </Space>

              <Button
                type="primary"
                htmlType="submit"
                block
                size="large"
                loading={createOrder.isPending}
                style={{ marginTop: 24 }}
              >
                Invia ordine
              </Button>
            </Form>
          </Card>
        </Col>

        <Col xs={24} lg={10}>
          <Card title="Storico del cliente" loading={ordersQuery.isLoading}>
            {selectedContactId ? (
              <Space direction="vertical" size="large" style={{ width: '100%' }}>
                <Statistic title="Ordini registrati" value={previousOrders.length} />
                <List
                  dataSource={previousOrders}
                  locale={{ emptyText: 'Nessun ordine precedente' }}
                  renderItem={(order: Order) => (
                    <List.Item>
                      <Space direction="vertical" size={2} style={{ width: '100%' }}>
                        <Typography.Text strong>
                          {new Date(order.orderDate).toLocaleDateString('it-IT')} · €
                          {order.totalValue.toLocaleString('it-IT', { maximumFractionDigits: 0 })}
                        </Typography.Text>
                        <Typography.Text type="secondary">Stato: {order.status}</Typography.Text>
                      </Space>
                    </List.Item>
                  )}
                />
              </Space>
            ) : (
              <Typography.Text type="secondary">
                Seleziona un cliente per vedere gli ordini precedenti.
              </Typography.Text>
            )}
          </Card>
        </Col>
      </Row>
    </Space>
  );
};
