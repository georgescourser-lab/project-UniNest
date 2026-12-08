"use client";

import { useActionState, useEffect, useState } from 'react';
import { addProperty, getAgents, verifyAgentAccess } from '@/app/actions/propertyActions';
import { getCurrentUser } from '@/app/actions/authActions';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { formatWhatsAppDisplay } from '@/lib/whatsapp';

export default function PostPropertyPage() {
  const [state, formAction, pending] = useActionState(addProperty, null);
  const [agents, setAgents] = useState<any[]>([]);
  const { user, isLoading, isVerifiedAgent, logout } = useAuth();
  const router = useRouter();

  const [checkingAccess, setCheckingAccess] = useState(true);
  const [verifiedAgent, setVerifiedAgent] = useState<any | null>(null);
  const [activeEmail, setActiveEmail] = useState<string | null>(null);

  const [previewFiles, setPreviewFiles] = useState<string[]>([]);
  const [compressedImages, setCompressedImages] = useState<string[]>([]);
  const [compressingFiles, setCompressingFiles] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function checkAgentStatus() {
      try {
        const [agentsData, serverUser] = await Promise.all([
          getAgents().catch(() => []),
          getCurrentUser().catch(() => null),
        ]);

        if (cancelled) return;
        setAgents(agentsData);

        const resolvedEmail = (user?.email || serverUser?.email || '').trim().toLowerCase();
        if (!resolvedEmail) {
          if (!isLoading) {
            router.replace('/login?next=/post-property');
          }
          return;
        }

        setActiveEmail(resolvedEmail);

        const access = await verifyAgentAccess(resolvedEmail).catch(() => ({
          isVerified: false,
          agent: null,
        }));

        if (cancelled) return;

        if (access.isVerified) {
          setVerifiedAgent(
            access.agent || {
              name: resolvedEmail.split('@')[0],
              email: resolvedEmail,
            }
          );
        } else if (isVerifiedAgent) {
          const matchedFromList = agentsData.find(
            (a: any) => a.email && a.email.trim().toLowerCase() === resolvedEmail
          );
          setVerifiedAgent(
            matchedFromList || {
              name: resolvedEmail.split('@')[0],
              email: resolvedEmail,
            }
          );
        } else {
          setVerifiedAgent(null);
        }
      } finally {
        if (!cancelled) {
          setCheckingAccess(false);
        }
      }
    }

    if (!isLoading) {
      checkAgentStatus();
    }

    return () => {
      cancelled = true;
    };
  }, [isLoading, user, router]);

  const compressImageFileToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const rawDataUrl = typeof event.target?.result === 'string' ? event.target.result : '';
        if (!rawDataUrl) {
          resolve('');
          return;
        }
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 1000;
            let width = img.width || 800;
            let height = img.height || 600;
            if (width > maxDim || height > maxDim) {
              if (width >= height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, width, height);
              const compressed = canvas.toDataURL('image/jpeg', 0.8);
              resolve(compressed || rawDataUrl);
              return;
            }
          } catch {
            // Fall back to raw data URL
          }
          resolve(rawDataUrl);
        };
        img.onerror = () => resolve(rawDataUrl);
        img.src = rawDataUrl;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) {
      setPreviewFiles([]);
      setCompressedImages([]);
      return;
    }
    const selected = Array.from(files).slice(0, 6);
    const urls = selected.map((file) => URL.createObjectURL(file));
    setPreviewFiles(urls);
    setCompressingFiles(true);
    try {
      const dataUrls = await Promise.all(selected.map((file) => compressImageFileToDataUrl(file)));
      const validDataUrls = dataUrls.filter(Boolean);
      setCompressedImages(validDataUrls);
      if (validDataUrls.length > 0) {
        setPreviewFiles(validDataUrls);
      }
    } finally {
      setCompressingFiles(false);
    }
  };

  const parsedImageUrls = imageUrlInput
    .split(/[\n,]+/)
    .map(u => u.trim())
    .filter(u => u.startsWith('http://') || u.startsWith('https://'));

  if (isLoading || checkingAccess) {
    return (
      <div className="container page-top" style={{ display: 'grid', placeItems: 'center', minHeight: '60vh', textAlign: 'center' }}>
        <div>
          <div className="spinner" style={{ margin: '0 auto 1.25rem' }} />
          <p className="muted">Verifying agent authorization…</p>
        </div>
      </div>
    );
  }

  if (!verifiedAgent) {
    return (
      <div className="container page-top" style={{ paddingBottom: '4rem' }}>
        <div className="modal" style={{ margin: '0 auto', animation: 'none', boxShadow: 'var(--shadow-2)', maxWidth: '520px' }}>
          <div className="modal-icon warn">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
          </div>
          <span className="eyebrow">Agents only</span>
          <h1 className="h2" style={{ margin: '0.75rem 0' }}>Verified agents only</h1>
          <p>Only verified UniNest campus agents are authorized to post vacant houses.</p>
          {activeEmail && (
            <div className="alert alert-info" style={{ marginTop: '1.25rem' }}>
              Signed in as <strong>{activeEmail}</strong>
            </div>
          )}
          <div className="modal-actions">
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.push('/login?next=/post-property');
              }}
              className="btn btn-primary"
            >
              Switch to agent account
            </button>
            <Link href="/search" className="btn btn-secondary">
              ← Back to properties
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const SECTIONS = [
    ['basics', '01', 'Basic information'],
    ['location', '02', 'Location & details'],
    ['amenities', '03', 'Amenities'],
    ['media', '04', 'Media & photos'],
  ];

  return (
    <div className="container page-top" style={{ paddingBottom: '3rem' }}>
      <header className="page-head">
        <div>
          <span className="eyebrow">Verified agent portal</span>
          <h1 className="h1">
            Post a <span className="serif-it accent">vacant</span> house
          </h1>
          <p className="lead">List a verified vacancy for students. It goes live on the Properties page instantly.</p>
        </div>
        <div className="alert alert-success" style={{ flexDirection: 'column', gap: '0.25rem', maxWidth: '320px' }}>
          <strong>✓ {verifiedAgent.name || activeEmail}</strong>
          <span style={{ fontSize: '0.82rem' }}>{activeEmail}</span>
        </div>
      </header>

      <div className="post-layout">
        <nav className="post-index" aria-label="Form sections">
          {SECTIONS.map(([id, n, label]) => (
            <a key={id} href={`#${id}`}>
              <span className="n">{n}</span>
              {label}
            </a>
          ))}
          <Link href="/search" className="text-btn" style={{ marginTop: '1.5rem' }}>← Back to properties</Link>
        </nav>

        <form action={formAction} className="post-form">
          <section id="basics" className="form-block">
            <div className="form-block-head"><span className="n">01</span><h2>Basic information</h2></div>
            <div className="form-grid">
              <label className="field">
                <span>Property title <span className="req">*</span></span>
                <input type="text" name="title" required placeholder="e.g. Sunny bedsitter 5 min from KU gate" />
              </label>

              <label className="field">
                <span>Assign verified agent</span>
                <select name="agent_id" defaultValue={verifiedAgent?.id ? String(verifiedAgent.id) : ''}>
                  <option value="">Select agent…</option>
                  {agents.map(agent => {
                    const wa = formatWhatsAppDisplay(agent.whatsapp);
                    return (
                      <option key={agent.id} value={agent.id}>
                        {wa ? `${agent.name} (WhatsApp: ${wa})` : agent.name}
                      </option>
                    );
                  })}
                </select>
              </label>

              <div className="form-row-2">
                <label className="field">
                  <span>Property type <span className="req">*</span></span>
                  <select name="type" required defaultValue="">
                    <option value="">Select a type…</option>
                    <option value="2 Bedroom">2 Bedroom</option>
                    <option value="1 Bedroom">1 Bedroom</option>
                    <option value="Studio">Studio</option>
                    <option value="Bedsitter">Bedsitter</option>
                    <option value="Single Room">Single Room</option>
                  </select>
                </label>

                <label className="field">
                  <span>Monthly rent (KSH) <span className="req">*</span></span>
                  <input type="text" name="rent" required placeholder="e.g. 8,500" inputMode="numeric" />
                </label>
              </div>
            </div>
          </section>

          <section id="location" className="form-block">
            <div className="form-block-head"><span className="n">02</span><h2>Location & details</h2></div>
            <div className="form-grid">
              <div className="form-row-2">
                <label className="field">
                  <span>Location <span className="req">*</span></span>
                  <input type="text" name="location" required placeholder="e.g. Kahawa Wendani, near KU" />
                </label>
                <label className="field">
                  <span>Distance to campus</span>
                  <input type="text" name="distance" placeholder="e.g. 5 min walk" />
                </label>
              </div>
              <label className="field">
                <span>Description</span>
                <textarea name="description" rows={5} placeholder="Water, security, natural light, what makes it great for students…"></textarea>
              </label>
            </div>
          </section>

          <section id="amenities" className="form-block">
            <div className="form-block-head"><span className="n">03</span><h2>Amenities</h2></div>
            <div className="check-tiles">
              {['WiFi Included', 'Furnished', 'Laundry on-site', 'Air Conditioning', 'Gym', 'Parking', 'Pet Friendly'].map(amenity => (
                <label key={amenity} className="check-tile">
                  <input type="checkbox" name="amenities" value={amenity} />
                  <span>{amenity}</span>
                </label>
              ))}
            </div>
          </section>

          <section id="media" className="form-block">
            <div className="form-block-head"><span className="n">04</span><h2>Media & photos</h2></div>
            <p className="muted" style={{ marginBottom: '1.25rem' }}>
              Upload image files, paste image URLs, or both. Photos are optimized automatically.
            </p>

            <div className="upload-grid">
              <div className="upload-box">
                <label className="field">
                  <span>Upload image files</span>
                  <input
                    type="hidden"
                    name="compressed_images_json"
                    value={compressedImages.length > 0 ? JSON.stringify(compressedImages) : ''}
                  />
                  <input
                    type="file"
                    name={compressedImages.length > 0 ? undefined : "images"}
                    accept="image/png, image/jpeg, image/webp"
                    multiple
                    onChange={handleFileChange}
                  />
                  <small>
                    {compressingFiles
                      ? 'Optimizing selected photos for fast upload…'
                      : 'Upload photos directly from your device (max 50MB each).'}
                  </small>
                </label>
              </div>

              <div className="upload-box">
                <label className="field">
                  <span>Image web URL(s)</span>
                  <textarea
                    name="image_urls"
                    rows={2}
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', minHeight: 0 }}
                    placeholder="https://…"
                  />
                  <small>Separate multiple URLs with new lines or commas.</small>
                </label>
              </div>
            </div>

            {(previewFiles.length > 0 || parsedImageUrls.length > 0) && (
              <div style={{ marginTop: '1.25rem' }}>
                <span className="eyebrow no-pin">
                  Preview · {previewFiles.length} file{previewFiles.length !== 1 ? 's' : ''}, {parsedImageUrls.length} URL{parsedImageUrls.length !== 1 ? 's' : ''}
                </span>
                <div className="thumbs">
                  {previewFiles.map((url, idx) => (
                    <div key={`file-prev-${idx}`} className="thumb">
                      <img src={url} alt="Uploaded file preview" />
                      <span className="tag">FILE</span>
                    </div>
                  ))}
                  {parsedImageUrls.map((url, idx) => (
                    <div key={`url-prev-${idx}`} className="thumb">
                      <img src={url} alt="URL preview" onError={(e) => { const el = e.currentTarget.parentElement; if (el) el.style.display = 'none'; }} />
                      <span className="tag url">URL</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <label className="field" style={{ marginTop: '1.5rem' }}>
              <span>Videos (optional walkthroughs)</span>
              <input type="file" name="videos" accept="video/mp4, video/webm, video/ogg" multiple />
              <small>Short MP4/WEBM clips, max 50MB each.</small>
            </label>
          </section>

          {state?.error ? (
            <div className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>
              {state.error}
            </div>
          ) : null}

          {state?.success ? (
            <div className="alert alert-success" role="status" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', padding: '1.5rem' }}>
              <strong style={{ fontSize: '1.1rem' }}>✓ House posted successfully!</strong>
              <Link href="/search" className="btn btn-success">View properties</Link>
            </div>
          ) : (
            <div className="submit-bar">
              <span className="hint">All fields marked * are required.</span>
              <div className="row" style={{ gap: '0.5rem' }}>
                <Link href="/search" className="btn btn-ghost-night">Cancel</Link>
                <button type="submit" className="btn btn-accent" disabled={pending || compressingFiles}>
                  {pending ? 'Posting…' : compressingFiles ? 'Preparing photos…' : 'Post house'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
