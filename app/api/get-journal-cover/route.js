import { NextResponse } from 'next/server';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get('url');

  if (!targetUrl) {
    return NextResponse.json({ error: 'URL is required' }, { status: 400 });
  }

  try {
    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      },
      redirect: 'follow'
    });
    
    const html = await response.text();

    // Mencari meta tag og:image (standard untuk gambar preview)
    const ogImageMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
                         html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    
    if (ogImageMatch && ogImageMatch[1]) {
      return NextResponse.json({ coverUrl: ogImageMatch[1] });
    }

    // Mencari tag link image_src
    const linkImageMatch = html.match(/<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i);
    if (linkImageMatch && linkImageMatch[1]) {
      return NextResponse.json({ coverUrl: linkImageMatch[1] });
    }

    // Mencari gambar dengan class thumbnail di OJS
    const thumbMatch = html.match(/<div[^>]+class=["']thumbnail["'][^>]*>\s*<img[^>]+src=["']([^"']+)["']/i) ||
                       html.match(/<div[^>]+class=["']issue-cover["'][^>]*>\s*<img[^>]+src=["']([^"']+)["']/i);
    if (thumbMatch && thumbMatch[1]) {
      return NextResponse.json({ coverUrl: thumbMatch[1] });
    }

    // Mencari gambar Page Header Logo (Sangat umum di OJS UMPO)
    const headerLogoMatch = html.match(/<img[^>]+src=["']([^"']+)["'][^>]+alt=["']Page Header Logo["']/i) ||
                            html.match(/<img[^>]+alt=["']Page Header Logo["'][^>]+src=["']([^"']+)["']/i) ||
                            html.match(/src=["']([^"']+\/public\/journals\/[^"']+)["']/i);
    
    if (headerLogoMatch && headerLogoMatch[1]) {
      // Pastikan URL lengkap
      let imageUrl = headerLogoMatch[1];
      if (imageUrl.startsWith('/')) {
        const urlObj = new URL(targetUrl);
        imageUrl = `${urlObj.protocol}//${urlObj.host}${imageUrl}`;
      }
      return NextResponse.json({ coverUrl: imageUrl });
    }

    return NextResponse.json({ error: 'No cover found' }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch' }, { status: 500 });
  }
}
