import { act } from 'react';
import { MemoryRouter, useNavigate, Routes, Route } from 'react-router-dom';
import PropTypes from 'prop-types';
import { render } from '../test/test-utils';
import ScrollToTop from './ScrollToTop';

// Stubs matchMedia so only the (min-width: 768px) query matches, and only when `desktop` is true.
const stubViewport = (desktop) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => ({
    matches: /min-width:\s*768px/.test(query) ? desktop : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  })));
};

// Exposes the router navigate function to the test.
const NavigatorHarness = ({ onReady }) => {
  onReady(useNavigate());
  return <div />;
};

NavigatorHarness.propTypes = { onReady: PropTypes.func.isRequired };

// Renders ScrollToTop on /page-a and returns a navigate function.
const renderAndGetNavigate = () => {
  let navigate;
  render(
    <MemoryRouter initialEntries={['/page-a']}>
      <ScrollToTop />
      <Routes>
        <Route path="*" element={<NavigatorHarness onReady={(nav) => { navigate = nav; }} />} />
      </Routes>
    </MemoryRouter>
  );
  return navigate;
};

describe('ScrollToTop resets the element that actually scrolls', () => {
  let mainContent;

  beforeEach(() => {
    mainContent = document.createElement('div');
    mainContent.className = 'main-content';
    mainContent.scrollTo = vi.fn();
    document.body.appendChild(mainContent);
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    mainContent.remove();
    vi.unstubAllGlobals();
  });

  it('scrolls the window on mobile, where .main-content is not a scroll container', async () => {
    stubViewport(false);
    const navigate = renderAndGetNavigate();
    await act(async () => {});
    window.scrollTo.mockClear();
    mainContent.scrollTo.mockClear();

    await act(async () => {
      navigate('/page-b');
    });

    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
    expect(mainContent.scrollTo).not.toHaveBeenCalled();
  });

  it('scrolls .main-content from 768px, where it is the scroll container', async () => {
    stubViewport(true);
    const navigate = renderAndGetNavigate();
    await act(async () => {});
    window.scrollTo.mockClear();
    mainContent.scrollTo.mockClear();

    await act(async () => {
      navigate('/page-b');
    });

    expect(mainContent.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
