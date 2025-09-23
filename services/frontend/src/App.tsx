
import { useState } from 'react'
import './App.css'

interface Customer {
  customer_uuid: string;
  business_name: string;
  rfm_segmento_italiano: string;
  territorio: 'FRANCESCO' | 'JOHN' | 'IVAN_ALL';
  regione: string;
  ltcv: number;
  ultimo_acquisto: string;
}

const CustomerCard = ({ customer, onClick }: { customer: Customer, onClick?: (c: Customer) => void }) => {
  const territoryColor = customer.territorio === 'FRANCESCO' ? '#e74c3c' : 
                        customer.territorio === 'JOHN' ? '#3498db' : '#27ae60';
  
  return (
    <div 
      style={{
        background: 'white',
        borderRadius: '12px',
        borderLeft: `4px solid ${territoryColor}`,
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        padding: '20px',
        margin: '16px 0',
        cursor: 'pointer',
        transition: 'transform 0.2s, box-shadow 0.2s'
      }}
      onClick={() => onClick?.(customer)}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.15)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h2 style={{ margin: 0, color: '#2c3e50', fontSize: '18px' }}>{customer.business_name}</h2>
        <span style={{ 
          background: '#f39c12', 
          color: 'white', 
          padding: '4px 12px', 
          borderRadius: '20px', 
          fontSize: '14px',
          fontWeight: 'bold'
        }}>
          {customer.rfm_segmento_italiano}
        </span>
      </div>
      
      <div style={{ display: 'grid', gap: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ color: '#7f8c8d' }}>LTCV:</span>
          <strong>€{customer.ltcv.toLocaleString()}</strong>
        </div>
        
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ color: '#7f8c8d' }}>Ultimo ordine:</span>
          <strong>{customer.ultimo_acquisto}</strong>
        </div>
        
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ color: '#7f8c8d' }}>Territorio:</span>
          <strong>{customer.regione} ({customer.territorio})</strong>
        </div>
      </div>
      
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-evenly', 
        marginTop: '16px',
        paddingTop: '16px',
        borderTop: '1px solid #ecf0f1'
      }}>
        <button 
          style={{ 
            background: 'none', 
            border: 'none', 
            fontSize: '24px', 
            cursor: 'pointer',
            padding: '8px',
            borderRadius: '6px',
            transition: 'background 0.2s'
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = '#f8f9fa'}
          onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
        >📞</button>
        <button 
          style={{ 
            background: 'none', 
            border: 'none', 
            fontSize: '24px', 
            cursor: 'pointer',
            padding: '8px',
            borderRadius: '6px',
            transition: 'background 0.2s'
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = '#f8f9fa'}
          onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
        >💬</button>
        <button 
          style={{ 
            background: 'none', 
            border: 'none', 
            fontSize: '24px', 
            cursor: 'pointer',
            padding: '8px',
            borderRadius: '6px',
            transition: 'background 0.2s'
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = '#f8f9fa'}
          onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
        >🗺️</button>
      </div>
    </div>
  );
};

const FilterBar = ({ searchTerm, onSearchChange, selectedTerritory, onTerritoryChange, resultCount }: {
  searchTerm: string;
  onSearchChange: (term: string) => void;
  selectedTerritory: string;
  onTerritoryChange: (territory: string) => void;
  resultCount: number;
}) => (
  <div style={{ 
    marginBottom: '24px', 
    padding: '20px',
    background: 'white',
    borderRadius: '12px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
  }}>
    <h3 style={{ margin: '0 0 16px 0', color: '#2c3e50' }}>Filtri Clienti</h3>
    
    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
      <input
        type="text"
        placeholder="Cerca per nome cliente..."
        value={searchTerm}
        onChange={(e) => onSearchChange(e.target.value)}
        style={{
          padding: '10px 16px',
          border: '2px solid #e1e8ed',
          borderRadius: '8px',
          flex: '1',
          minWidth: '250px',
          fontSize: '14px',
          transition: 'border-color 0.2s'
        }}
        onFocus={(e) => e.target.style.borderColor = '#3498db'}
        onBlur={(e) => e.target.style.borderColor = '#e1e8ed'}
      />
      
      <select
        value={selectedTerritory}
        onChange={(e) => onTerritoryChange(e.target.value)}
        style={{
          padding: '10px 16px',
          border: '2px solid #e1e8ed',
          borderRadius: '8px',
          fontSize: '14px',
          cursor: 'pointer',
          minWidth: '180px'
        }}
      >
        <option value="ALL">Tutti i territori</option>
        <option value="FRANCESCO">Francesco (Sud)</option>
        <option value="JOHN">John (Nord)</option>
        <option value="IVAN_ALL">Ivan (Supervisore)</option>
      </select>
    </div>
    
    <div style={{ color: '#7f8c8d', fontSize: '14px' }}>
      Trovati {resultCount} clienti
    </div>
  </div>
);

const mockCustomers: Customer[] = [
  {
    customer_uuid: 'cust-001',
    business_name: 'Vape Store Milano',
    rfm_segmento_italiano: 'CAMPIONI',
    territorio: 'FRANCESCO',
    regione: 'Lombardia',
    ltcv: 15750,
    ultimo_acquisto: '2025-09-15'
  },
  {
    customer_uuid: 'cust-002', 
    business_name: 'Tabacchi Bianchi',
    rfm_segmento_italiano: 'CLIENTI FEDELI',
    territorio: 'JOHN',
    regione: 'Veneto',
    ltcv: 8920,
    ultimo_acquisto: '2025-09-18'
  },
  {
    customer_uuid: 'cust-003',
    business_name: 'Smoke Shop Napoli',
    rfm_segmento_italiano: 'A RISCHIO', 
    territorio: 'FRANCESCO',
    regione: 'Campania',
    ltcv: 5240,
    ultimo_acquisto: '2025-08-12'
  },
  {
    customer_uuid: 'cust-004',
    business_name: 'Vaping Corner Torino',
    rfm_segmento_italiano: 'POTENZIALI FEDELI',
    territorio: 'FRANCESCO', 
    regione: 'Piemonte',
    ltcv: 12400,
    ultimo_acquisto: '2025-09-20'
  },
  {
    customer_uuid: 'cust-005',
    business_name: 'E-Smoke Bologna',
    rfm_segmento_italiano: 'NUOVI CLIENTI',
    territorio: 'JOHN',
    regione: 'Emilia-Romagna', 
    ltcv: 3200,
    ultimo_acquisto: '2025-09-22'
  }
];

function App() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTerritory, setSelectedTerritory] = useState('ALL');

  const filteredCustomers = mockCustomers.filter(customer => {
    const matchesSearch = customer.business_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         customer.regione.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTerritory = selectedTerritory === 'ALL' || customer.territorio === selectedTerritory;
    return matchesSearch && matchesTerritory;
  });

  const handleCustomerClick = (customer: Customer) => {
    alert(`Dettagli cliente: ${customer.business_name}\nRFM: ${customer.rfm_segmento_italiano}\nLTCV: €${customer.ltcv.toLocaleString()}`);
  };

  return (
    <div style={{ backgroundColor: '#f5f6fa', minHeight: '100vh', padding: '20px' }}>
      <h1 style={{ 
        textAlign: 'center', 
        color: '#2c3e50', 
        marginBottom: '30px',
        fontSize: '28px',
        fontWeight: '600'
      }}>
        NEXUS-CRM TSvapo - Customer Intelligence
      </h1>
      
      <div style={{ maxWidth: '600px', margin: '0 auto' }}>
        <FilterBar
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          selectedTerritory={selectedTerritory}
          onTerritoryChange={setSelectedTerritory}
          resultCount={filteredCustomers.length}
        />
        
        <div>
          {filteredCustomers.length === 0 ? (
            <div style={{ 
              textAlign: 'center', 
              padding: '40px', 
              color: '#7f8c8d',
              background: 'white',
              borderRadius: '12px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
            }}>
              Nessun cliente trovato con i filtri selezionati
            </div>
          ) : (
            filteredCustomers.map(customer => (
              <CustomerCard 
                key={customer.customer_uuid} 
                customer={customer} 
                onClick={handleCustomerClick}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default App;