import os
from pathlib import Path

class NexusConfig:
    """Enterprise configuration management for NEXUS-CRM ETL"""
    
    def __init__(self):
        # Base directory - auto-detect o environment variable
        self.base_dir = self._detect_base_directory()
        
        # Configurazioni principali
        self.data_sources_dir = os.getenv('NEXUS_DATA_SOURCES', 
                                         os.path.join(self.base_dir, 'data_sources'))
        self.exports_dir = os.getenv('NEXUS_EXPORTS', 
                                    os.path.join(self.base_dir, 'data_exports'))
        self.docs_dir = os.getenv('NEXUS_DOCS', 
                                 os.path.join(self.base_dir, 'docs'))
        
        # Working directory per state files
        self.working_dir = os.getcwd()
        
        # Validazione percorsi
        self._validate_paths()
    
    def _detect_base_directory(self):
        """Auto-detect base directory based on environment"""
        # Priority 1: Environment variable
        if os.getenv('NEXUS_BASE_DIR'):
            return os.getenv('NEXUS_BASE_DIR')
        
        # Priority 2: Docker container detection
        if os.path.exists('/app') and os.path.exists('/app/data_sources'):
            return '/app'
        
        # Priority 3: Development environment
        current_dir = Path(__file__).parent.parent
        if (current_dir / 'data_sources').exists():
            return str(current_dir)
        
        # Priority 4: Current working directory
        return os.getcwd()
    
    def _validate_paths(self):
        """Validate that required directories exist"""
        required_dirs = [self.data_sources_dir, self.exports_dir]
        
        for dir_path in required_dirs:
            if not os.path.exists(dir_path):
                print(f'WARNING: Directory not found: {dir_path}')
    
    @property
    def paths(self):
        """Return PATHS dictionary for ETL pipeline"""
        return {
            'sources': self.data_sources_dir,
            'exports': self.exports_dir,
            'schema': os.path.join(self.docs_dir, 'data_schema.yml'),
            'state': os.path.join(self.working_dir, 'etl_state.json')
        }
    
    def get_deployment_info(self):
        """Debug information for deployment"""
        return {
            'base_dir': self.base_dir,
            'deployment_type': self._get_deployment_type(),
            'paths': self.paths,
            'environment_vars': {
                'NEXUS_BASE_DIR': os.getenv('NEXUS_BASE_DIR'),
                'NEXUS_DATA_SOURCES': os.getenv('NEXUS_DATA_SOURCES'),
                'NEXUS_EXPORTS': os.getenv('NEXUS_EXPORTS')
            }
        }
    
    def _get_deployment_type(self):
        """Detect deployment environment"""
        if os.path.exists('/.dockerenv'):
            return 'Docker Container'
        elif os.getenv('KUBERNETES_SERVICE_HOST'):
            return 'Kubernetes Pod'
        elif os.getenv('AWS_EXECUTION_ENV'):
            return 'AWS Environment'
        else:
            return 'Bare Metal / VM'

# Global configuration instance
config = NexusConfig()
