import { useEffect } from 'react';

interface Props {
  title: string;
  description: string;
  path?: string;
}

export const SeoHead: React.FC<Props> = ({ title, description, path = '/' }) => {
  useEffect(() => {
    document.title = title;
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', description);
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', `https://nylarion-studios.onrender.com${path}`);
    }
  }, [title, description, path]);

  return null;
};

