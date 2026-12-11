import type { ReactNode } from 'react';
import { Route, Routes } from 'react-router';
import DocumentMeta from './components/DocumentMeta';
import Footer from './components/Footer';
import NavBar from './components/NavBar';
import ScrollToTop from './components/ScrollToTop';
import AboutPage from './pages/AboutPage';
import AnalyzePage from './pages/AnalyzePage';
import HomePage from './pages/HomePage';
import IntelPage from './pages/IntelPage';
import NotFoundPage from './pages/NotFoundPage';
import { notFoundPage, pages, type PagePath } from './routes';

/** 每個頁面路徑對應的元件；新增頁面時型別會要求兩邊同步 */
const pageElements: Record<PagePath, ReactNode> = {
  '/': <HomePage />,
  '/analyze': <AnalyzePage />,
  '/intel': <IntelPage />,
  '/about': <AboutPage />,
};

export default function App() {
  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollToTop />
      <NavBar />
      <main className="flex flex-1 flex-col">
        <Routes>
          {pages.map(({ path, title, description }) => (
            <Route
              key={path}
              path={path}
              element={
                <>
                  <DocumentMeta title={title} description={description} />
                  {pageElements[path]}
                </>
              }
            />
          ))}
          <Route
            path="*"
            element={
              <>
                <DocumentMeta {...notFoundPage} />
                <NotFoundPage />
              </>
            }
          />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}
