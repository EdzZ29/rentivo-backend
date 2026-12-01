import { mediaUrl } from './media-url.js';

const config = {
  media: { root: '/srv/media', publicBaseUrl: 'http://localhost:4000' },
};

describe('mediaUrl', () => {
  it('builds an absolute URL under /media', () => {
    expect(mediaUrl('demo/cars/toyota-vios.webp', config)).toBe(
      'http://localhost:4000/media/demo/cars/toyota-vios.webp',
    );
  });

  it('encodes unsafe characters per segment', () => {
    expect(mediaUrl('demo/my photo #1.webp', config)).toBe(
      'http://localhost:4000/media/demo/my%20photo%20%231.webp',
    );
  });

  it('normalizes Windows separators', () => {
    expect(mediaUrl('demo\\cars\\a.webp', config)).toBe(
      'http://localhost:4000/media/demo/cars/a.webp',
    );
  });

  it.each([
    '/etc/passwd',
    '../.env',
    'demo/../../x',
    'demo//x',
    'http://evil.test/x.png',
    'C:/x.png',
  ])('rejects %s', (path) => {
    expect(() => mediaUrl(path, config)).toThrow('Invalid media path');
  });
});
