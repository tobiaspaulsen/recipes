import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { Layout } from './components/Layout'
import { watchForUpdates } from './lib/updates'
import { CookPage } from './pages/CookPage'
import { DinnerPickerPage } from './pages/DinnerPickerPage'
import { DinnerPlanPage } from './pages/DinnerPlanPage'
import { NewRecipePage } from './pages/NewRecipePage'
import { RecipeEditorPage } from './pages/RecipeEditorPage'
import { RecipePage } from './pages/RecipePage'
import { RecipesPage } from './pages/RecipesPage'
import { SettingsPage } from './pages/SettingsPage'
import { ShopForDinnersPage } from './pages/ShopForDinnersPage'
import { ShoppingListPage } from './pages/ShoppingListPage'

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <ShoppingListPage /> },
      { path: 'middag', element: <DinnerPlanPage />, handle: { wide: true } },
      { path: 'middag/finn', element: <DinnerPickerPage />, handle: { wide: true } },
      { path: 'middag/handle', element: <ShopForDinnersPage />, handle: { wide: true } },
      { path: 'oppskrifter', element: <RecipesPage />, handle: { wide: true } },
      { path: 'oppskrifter/ny', element: <NewRecipePage /> },
      { path: 'oppskrifter/ny/skriv', element: <RecipeEditorPage />, handle: { fullscreen: true, wide: true } },
      { path: 'oppskrifter/:id', element: <RecipePage />, handle: { wide: true } },
      { path: 'oppskrifter/:id/lag', element: <CookPage />, handle: { fullscreen: true, wide: true } },
      { path: 'oppskrifter/:id/rediger', element: <RecipeEditorPage />, handle: { fullscreen: true, wide: true } },
      { path: 'innstillinger', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

if (import.meta.env.PROD) watchForUpdates(router)

export function App() {
  return <RouterProvider router={router} />
}
