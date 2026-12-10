
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useDashboard } from "../dashboard-context";
import styles from "./page.module.css";

const CROP_SIZE = 320;
const OUTPUT_SIZE = 512;

export default function ProfilePage() {
    const {
        user,
        profile,
        affiliations,
        refreshAccount,
    } = useDashboard();

    const [image, setImage] = useState(null);
    const [previewUrl, setPreviewUrl] = useState("");
    const [zoom, setZoom] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const canvasRef = useRef(null);
    const fileInputRef = useRef(null);
    const dragRef = useRef(null);

    const fullName =
        user?.full_name ||
        [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
        "Member";

    const initials = fullName
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("");

    useEffect(() => {
        return () => {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    const getDimensions = useCallback(() => {
        if (!image) return null;

        const scale =
            Math.max(
                CROP_SIZE / image.naturalWidth,
                CROP_SIZE / image.naturalHeight
            ) * zoom;

        const width = image.naturalWidth * scale;
        const height = image.naturalHeight * scale;

        const x = (CROP_SIZE - width) / 2 + offset.x;
        const y = (CROP_SIZE - height) / 2 + offset.y;

        return { width, height, x, y };
    }, [image, zoom, offset]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !image) return;

        const context = canvas.getContext("2d");
        const dimensions = getDimensions();

        if (!dimensions) return;

        context.clearRect(0, 0, CROP_SIZE, CROP_SIZE);
        context.fillStyle = "#eef2f5";
        context.fillRect(0, 0, CROP_SIZE, CROP_SIZE);

        context.drawImage(
            image,
            dimensions.x,
            dimensions.y,
            dimensions.width,
            dimensions.height
        );
    }, [image, zoom, offset, getDimensions]);

    function handleImageSelection(event) {
        const file = event.target.files?.[0];
        if (!file) return;

        setError("");
        setSuccess("");

        if (!file.type.startsWith("image/")) {
            setError("Please select a valid image.");
            event.target.value = "";
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            setError("The image must be smaller than 10 MB.");
            event.target.value = "";
            return;
        }

        const url = URL.createObjectURL(file);
        const selectedImage = new window.Image();

        selectedImage.onload = () => {
            setPreviewUrl(url);
            setImage(selectedImage);
            setZoom(1);
            setOffset({ x: 0, y: 0 });
        };

        selectedImage.onerror = () => {
            URL.revokeObjectURL(url);
            setError("We couldn't open that image. Try another one.");
        };

        selectedImage.src = url;
        event.target.value = "";
    }

    function startDragging(event) {
        if (!image) return;

        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);

        dragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            offsetX: offset.x,
            offsetY: offset.y,
        };
    }

    function dragImage(event) {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId || !image) return;

        const scale =
            Math.max(
                CROP_SIZE / image.naturalWidth,
                CROP_SIZE / image.naturalHeight
            ) * zoom;

        const width = image.naturalWidth * scale;
        const height = image.naturalHeight * scale;

        const maxX = Math.max(0, (width - CROP_SIZE) / 2);
        const maxY = Math.max(0, (height - CROP_SIZE) / 2);

        const nextX = drag.offsetX + event.clientX - drag.startX;
        const nextY = drag.offsetY + event.clientY - drag.startY;

        setOffset({
            x: Math.min(maxX, Math.max(-maxX, nextX)),
            y: Math.min(maxY, Math.max(-maxY, nextY)),
        });
    }

    function stopDragging() {
        dragRef.current = null;
    }

    async function savePhoto() {
        const canvas = canvasRef.current;
        if (!canvas || !image) return;

        setSaving(true);
        setError("");
        setSuccess("");

        try {
            const dimensions = getDimensions();

            if (!dimensions) {
                throw new Error("Unable to process the selected image.");
            }

            const output = document.createElement("canvas");

            output.width = OUTPUT_SIZE;
            output.height = OUTPUT_SIZE;

            const context = output.getContext("2d");
            const ratio = OUTPUT_SIZE / CROP_SIZE;

            context.drawImage(
                image,
                dimensions.x * ratio,
                dimensions.y * ratio,
                dimensions.width * ratio,
                dimensions.height * ratio
            );

            const blob = await new Promise((resolve, reject) => {
                output.toBlob(
                    (result) => {
                        if (result) resolve(result);
                        else reject(new Error("Could not process the image."));
                    },
                    "image/jpeg",
                    0.9
                );
            });

            const formData = new FormData();
            formData.append("profile_photo", blob, "profile-photo.jpg");

            const token = sessionStorage.getItem("authToken");

            if (!token) {
                throw new Error("Your session has expired. Please sign in again.");
            }

            const response = await fetch("/backend-api/v1/auth/me/", {
                method: "PATCH",
                headers: {
                    Authorization: `Token ${token}`,
                },
                body: formData,
            });

            const data = await response.json();

            if (!response.ok) {
                const message =
                    data.profile_photo?.[0] ||
                    data.detail ||
                    "Unable to save your profile photo.";

                throw new Error(message);
            }

            await refreshAccount();
            setImage(null);
            setPreviewUrl("");
            setOffset({ x: 0, y: 0 });
            setZoom(1);
            setSuccess("Your profile photo has been updated.");
        } catch (err) {
            setError(err.message || "Something went wrong while saving.");
        } finally {
            setSaving(false);
        }
    }

    const activeAffiliation = affiliations?.[0];

    return (
        <div className={styles.profilePage}>
            <header className={styles.pageHeading}>
                <div>
                    <span className={styles.eyebrow}>YOUR ACCOUNT</span>
                    <h1>My Profile</h1>
                    <p>Manage your personal information and profile photo.</p>
                </div>
            </header>

            <section className={styles.profileCard}>
                <div className={styles.identity}>
                    <div className={styles.avatar}>
                        {profile?.profile_photo ? (
                            <Image
                                src={profile.profile_photo}
                                alt={fullName}
                                width={100}
                                height={100}
                                unoptimized
                            />
                        ) : (
                            <span>{initials}</span>
                        )}
                    </div>

                    <div className={styles.identityDetails}>
                        <h2>{fullName}</h2>
                        <p>{user?.email || "No email address provided"}</p>
                        <span className={styles.memberTag}>
                            {activeAffiliation?.affiliation_type?.replaceAll("_", " ") ||
                                "Membership pending"}
                        </span>
                    </div>
                </div>

                <div className={styles.profileDetails}>
                    <div>
                        <span>PHONE NUMBER</span>
                        <strong>{user?.phone || "Not provided"}</strong>
                    </div>
                    <div>
                        <span>GENDER CATEGORY</span>
                        <strong>{profile?.gender_category || "—"}</strong>
                    </div>
                    <div>
                        <span>ACTIVE AFFILIATIONS</span>
                        <strong>{affiliations?.length || 0}</strong>
                    </div>
                </div>
            </section>

            <section className={styles.photoCard}>
                <div className={styles.sectionHeading}>
                    <div>
                        <span className={styles.eyebrow}>PERSONALISE YOUR ACCOUNT</span>
                        <h2>Profile photo</h2>
                        <p>
                            Use a clear photo so your church family can recognise you.
                        </p>
                    </div>
                </div>

                {!image ? (
                    <div className={styles.uploadArea}>
                        <div className={styles.uploadIcon}>↑</div>
                        <h3>Choose a profile photo</h3>
                        <p>JPEG, PNG or WebP. Maximum file size: 10 MB.</p>

                        <button
                            type="button"
                            className={styles.primaryButton}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            Select photo
                        </button>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleImageSelection}
                            hidden
                        />
                    </div>
                ) : (
                    <div className={styles.editor}>
                        <div className={styles.editorPreview}>
                            <canvas
                                ref={canvasRef}
                                width={CROP_SIZE}
                                height={CROP_SIZE}
                                className={styles.cropCanvas}
                                onPointerDown={startDragging}
                                onPointerMove={dragImage}
                                onPointerUp={stopDragging}
                                onPointerCancel={stopDragging}
                                onLostPointerCapture={stopDragging}
                            />
                            <p>Drag the image to reposition it.</p>
                        </div>

                        <div className={styles.editorControls}>
                            <label htmlFor="photo-zoom">Zoom</label>
                            <input
                                id="photo-zoom"
                                type="range"
                                min="1"
                                max="3"
                                step="0.01"
                                value={zoom}
                                onChange={(event) => {
                                    setZoom(Number(event.target.value));
                                    setOffset({ x: 0, y: 0 });
                                }}
                            />
                            <div className={styles.zoomLabels}>
                                <span>Fit</span>
                                <span>{zoom.toFixed(1)}×</span>
                            </div>

                            <button
                                type="button"
                                className={styles.primaryButton}
                                onClick={savePhoto}
                                disabled={saving}
                            >
                                {saving ? "Saving photo..." : "Save photo"}
                            </button>

                            <button
                                type="button"
                                className={styles.secondaryButton}
                                onClick={() => {
                                    setImage(null);
                                    setPreviewUrl("");
                                    setZoom(1);
                                    setOffset({ x: 0, y: 0 });
                                }}
                                disabled={saving}
                            >
                                Choose another photo
                            </button>
                        </div>
                    </div>
                )}

                {error && <p className={styles.errorMessage}>{error}</p>}
                {success && <p className={styles.successMessage}>{success}</p>}
            </section>
        </div>
    );
}
