# SEO: sitemap, robots, static assets, APK downloads (read-only)
import os
import xml.etree.ElementTree as ET
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL').rstrip('/')
NS = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}


@pytest.fixture(scope="module")
def sitemap_locs():
    r = requests.get(f"{BASE_URL}/api/public/sitemap.xml", timeout=30)
    assert r.status_code == 200
    assert "xml" in r.headers.get("content-type", "")
    root = ET.fromstring(r.content)
    return [e.text for e in root.findall("s:url/s:loc", NS)]


class TestSitemap:
    def test_count(self, sitemap_locs):
        assert len(sitemap_locs) == 43, len(sitemap_locs)

    def test_all_canonical_domain(self, sitemap_locs):
        assert all(l.startswith("https://pinslib.in/") for l in sitemap_locs)

    def test_contains_key_urls(self, sitemap_locs):
        for p in ["https://pinslib.in/", "https://pinslib.in/library-management-software",
                  "https://pinslib.in/study-libraries", "https://pinslib.in/study-libraries/uttar-pradesh",
                  "https://pinslib.in/library/PINSEC-4821"]:
            assert p in sitemap_locs, p

    def test_state_count(self, sitemap_locs):
        assert len([l for l in sitemap_locs if "/study-libraries/" in l]) == 36

    def test_no_duplicates(self, sitemap_locs):
        assert len(set(sitemap_locs)) == len(sitemap_locs)


class TestStatic:
    def test_robots(self):
        r = requests.get(f"{BASE_URL}/robots.txt", timeout=30)
        assert r.status_code == 200
        assert "Sitemap:" in r.text and "Disallow: /admin" in r.text

    def test_static_sitemap(self):
        r = requests.get(f"{BASE_URL}/sitemap.xml", timeout=30)
        assert r.status_code == 200
        assert "<sitemapindex" in r.text or "<urlset" in r.text

    @pytest.mark.parametrize("apk", ["pinslib-owner.apk", "pinslib-library.apk"])
    def test_apk(self, apk):
        r = requests.get(f"{BASE_URL}/downloads/{apk}", timeout=60, stream=True)
        assert r.status_code == 200
        ct = r.headers.get("content-type", "")
        assert "text/html" not in ct, ct
        head = next(r.iter_content(4))
        assert head[:2] == b"PK", head
