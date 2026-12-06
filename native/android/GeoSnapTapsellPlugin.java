package com.mahdimokhtari.geosnap;

import android.app.Activity;
import android.graphics.Color;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import ir.tapsell.mediation.Tapsell;
import ir.tapsell.mediation.ad.AdStateListener;
import ir.tapsell.mediation.ad.request.BannerSize;
import ir.tapsell.mediation.ad.request.RequestResultListener;
import ir.tapsell.mediation.ad.views.banner.BannerContainer;

@CapacitorPlugin(name = "GeoSnapTapsell")
public class GeoSnapTapsellPlugin extends Plugin {
    private BannerContainer bannerContainer;
    private String responseId;
    private boolean requestPending = false;
    private boolean wantsVisible = false;
    private boolean bannerDisplayed = false;

    @PluginMethod
    public void showBanner(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("GeoSnap activity is not available.");
            return;
        }

        final String zoneId;
        try {
            zoneId = getContext().getString(R.string.tapsell_zone_id).trim();
        } catch (Exception error) {
            call.reject("Tapsell Zone ID is not configured: " + error.getMessage());
            return;
        }

        if (zoneId.isEmpty()) {
            call.reject("Tapsell Zone ID is empty. Check the TAPSELL_ZONE_ID GitHub secret.");
            return;
        }

        wantsVisible = true;
        if (bannerDisplayed) {
            JSObject result = new JSObject();
            result.put("impression", true);
            result.put("alreadyDisplayed", true);
            call.resolve(result);
            return;
        }
        if (responseId != null) {
            showLoadedBanner(call);
            return;
        }
        if (requestPending) {
            JSObject result = new JSObject();
            result.put("pending", true);
            call.resolve(result);
            return;
        }

        requestPending = true;
        activity.runOnUiThread(() -> Tapsell.requestBannerAd(
            zoneId,
            BannerSize.BANNER_320_50,
            new RequestResultListener() {
                @Override
                public void onSuccess(String adId) {
                    requestPending = false;
                    responseId = adId;
                    if (!wantsVisible) {
                        Tapsell.destroyBannerAd(responseId);
                        responseId = null;
                        call.reject("Banner request completed after the home screen was closed.");
                        return;
                    }
                    showLoadedBanner(call);
                }

                @Override
                public void onFailure(String message) {
                    requestPending = false;
                    wantsVisible = false;
                    call.reject("Tapsell banner request failed (no fill or SDK error): " + message);
                }
            }
        ));
    }

    private void showLoadedBanner(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null || responseId == null) {
            call.reject("Tapsell banner is not ready.");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                FrameLayout content = activity.findViewById(android.R.id.content);
                if (content == null) {
                    call.reject("Android content container is unavailable.");
                    return;
                }

                if (bannerContainer == null) {
                    bannerContainer = new BannerContainer(activity);
                    bannerContainer.setBackgroundColor(Color.WHITE);
                }

                ViewGroup parent = (ViewGroup) bannerContainer.getParent();
                if (parent != null) {
                    parent.removeView(bannerContainer);
                }

                FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
                );
                content.addView(bannerContainer, params);
                bannerContainer.bringToFront();

                final String activeResponseId = responseId;
                Tapsell.showBannerAd(
                    activeResponseId,
                    bannerContainer,
                    (FragmentActivity) activity,
                    new AdStateListener.Banner() {
                        @Override
                        public void onAdImpression() {
                            bannerDisplayed = true;
                            setWebBannerInset(true);
                            JSObject result = new JSObject();
                            result.put("impression", true);
                            call.resolve(result);
                        }

                        @Override
                        public void onAdClicked() {
                            // Tapsell handles the click action.
                        }

                        @Override
                        public void onAdFailed(String message) {
                            wantsVisible = false;
                            bannerDisplayed = false;
                            responseId = null;
                            removeBannerView();
                            call.reject("Tapsell received an ad but failed to display it: " + message);
                        }
                    }
                );
            } catch (Exception error) {
                removeBannerView();
                call.reject("Could not display Tapsell banner: " + error.getMessage());
            }
        });
    }

    @PluginMethod
    public void hideBanner(PluginCall call) {
        wantsVisible = false;
        bannerDisplayed = false;
        if (responseId != null) {
            Tapsell.destroyBannerAd(responseId);
            responseId = null;
        }
        removeBannerView();
        call.resolve();
    }

    private void removeBannerView() {
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                if (bannerContainer != null) {
                    ViewGroup parent = (ViewGroup) bannerContainer.getParent();
                    if (parent != null) {
                        parent.removeView(bannerContainer);
                    }
                    bannerContainer = null;
                }
                setWebBannerInset(false);
            });
        }
    }

    private void setWebBannerInset(boolean visible) {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        String action = visible ? "add" : "remove";
        getBridge().getWebView().evaluateJavascript(
            "document.documentElement.classList." + action + "('geosnap-tapsell-visible')",
            null
        );
    }
}
