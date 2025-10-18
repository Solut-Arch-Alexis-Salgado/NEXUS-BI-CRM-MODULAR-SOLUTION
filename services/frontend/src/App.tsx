import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from './router';
import { loadPipelineRulesFromBackend } from './domain/pipeline/rules';

const App = () => {
  useEffect(() => {
    void loadPipelineRulesFromBackend();
  }, []);

  return <RouterProvider router={router} />;
};

export default App;
