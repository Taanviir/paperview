/* Cut from WebView2.h of the Microsoft.Web.WebView2 package by trim.py.

Copyright (C) Microsoft Corporation. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * The name of Microsoft Corporation, or the names of its contributors
may not be used to endorse or promote products derived from this
software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
*/
#pragma once
#include <windows.h>
#include <objidl.h>
#include <oaidl.h>
#include <EventToken.h>

typedef interface ICoreWebView2 ICoreWebView2;
typedef interface ICoreWebView2AcceleratorKeyPressedEventArgs ICoreWebView2AcceleratorKeyPressedEventArgs;
typedef interface ICoreWebView2AcceleratorKeyPressedEventHandler ICoreWebView2AcceleratorKeyPressedEventHandler;
typedef interface ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler;
typedef interface ICoreWebView2BasicAuthenticationRequestedEventArgs ICoreWebView2BasicAuthenticationRequestedEventArgs;
typedef interface ICoreWebView2BasicAuthenticationRequestedEventHandler ICoreWebView2BasicAuthenticationRequestedEventHandler;
typedef interface ICoreWebView2BasicAuthenticationResponse ICoreWebView2BasicAuthenticationResponse;
typedef interface ICoreWebView2BrowserProcessExitedEventHandler ICoreWebView2BrowserProcessExitedEventHandler;
typedef interface ICoreWebView2CallDevToolsProtocolMethodCompletedHandler ICoreWebView2CallDevToolsProtocolMethodCompletedHandler;
typedef interface ICoreWebView2CapturePreviewCompletedHandler ICoreWebView2CapturePreviewCompletedHandler;
typedef interface ICoreWebView2ClearServerCertificateErrorActionsCompletedHandler ICoreWebView2ClearServerCertificateErrorActionsCompletedHandler;
typedef interface ICoreWebView2ClientCertificate ICoreWebView2ClientCertificate;
typedef interface ICoreWebView2ClientCertificateCollection ICoreWebView2ClientCertificateCollection;
typedef interface ICoreWebView2ClientCertificateRequestedEventArgs ICoreWebView2ClientCertificateRequestedEventArgs;
typedef interface ICoreWebView2ClientCertificateRequestedEventHandler ICoreWebView2ClientCertificateRequestedEventHandler;
typedef interface ICoreWebView2ContainsFullScreenElementChangedEventHandler ICoreWebView2ContainsFullScreenElementChangedEventHandler;
typedef interface ICoreWebView2ContentLoadingEventHandler ICoreWebView2ContentLoadingEventHandler;
typedef interface ICoreWebView2ContextMenuItem ICoreWebView2ContextMenuItem;
typedef interface ICoreWebView2ContextMenuRequestedEventHandler ICoreWebView2ContextMenuRequestedEventHandler;
typedef interface ICoreWebView2Controller ICoreWebView2Controller;
typedef interface ICoreWebView2Controller4 ICoreWebView2Controller4;
typedef interface ICoreWebView2ControllerOptions ICoreWebView2ControllerOptions;
typedef interface ICoreWebView2CookieManager ICoreWebView2CookieManager;
typedef interface ICoreWebView2CreateCoreWebView2CompositionControllerCompletedHandler ICoreWebView2CreateCoreWebView2CompositionControllerCompletedHandler;
typedef interface ICoreWebView2CreateCoreWebView2ControllerCompletedHandler ICoreWebView2CreateCoreWebView2ControllerCompletedHandler;
typedef interface ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler;
typedef interface ICoreWebView2CustomSchemeRegistration ICoreWebView2CustomSchemeRegistration;
typedef interface ICoreWebView2DOMContentLoadedEventHandler ICoreWebView2DOMContentLoadedEventHandler;
typedef interface ICoreWebView2Deferral ICoreWebView2Deferral;
typedef interface ICoreWebView2DevToolsProtocolEventReceiver ICoreWebView2DevToolsProtocolEventReceiver;
typedef interface ICoreWebView2DocumentTitleChangedEventHandler ICoreWebView2DocumentTitleChangedEventHandler;
typedef interface ICoreWebView2DownloadOperation ICoreWebView2DownloadOperation;
typedef interface ICoreWebView2DownloadStartingEventArgs ICoreWebView2DownloadStartingEventArgs;
typedef interface ICoreWebView2DownloadStartingEventHandler ICoreWebView2DownloadStartingEventHandler;
typedef interface ICoreWebView2Environment ICoreWebView2Environment;
typedef interface ICoreWebView2Environment10 ICoreWebView2Environment10;
typedef interface ICoreWebView2Environment15 ICoreWebView2Environment15;
typedef interface ICoreWebView2Environment8 ICoreWebView2Environment8;
typedef interface ICoreWebView2EnvironmentOptions ICoreWebView2EnvironmentOptions;
typedef interface ICoreWebView2EnvironmentOptions4 ICoreWebView2EnvironmentOptions4;
typedef interface ICoreWebView2ExecuteScriptCompletedHandler ICoreWebView2ExecuteScriptCompletedHandler;
typedef interface ICoreWebView2ExecuteScriptWithResultCompletedHandler ICoreWebView2ExecuteScriptWithResultCompletedHandler;
typedef interface ICoreWebView2FaviconChangedEventHandler ICoreWebView2FaviconChangedEventHandler;
typedef interface ICoreWebView2FileSystemHandle ICoreWebView2FileSystemHandle;
typedef interface ICoreWebView2Find ICoreWebView2Find;
typedef interface ICoreWebView2FindActiveMatchIndexChangedEventHandler ICoreWebView2FindActiveMatchIndexChangedEventHandler;
typedef interface ICoreWebView2FindMatchCountChangedEventHandler ICoreWebView2FindMatchCountChangedEventHandler;
typedef interface ICoreWebView2FindOptions ICoreWebView2FindOptions;
typedef interface ICoreWebView2FindStartCompletedHandler ICoreWebView2FindStartCompletedHandler;
typedef interface ICoreWebView2FocusChangedEventHandler ICoreWebView2FocusChangedEventHandler;
typedef interface ICoreWebView2FrameCreatedEventHandler ICoreWebView2FrameCreatedEventHandler;
typedef interface ICoreWebView2FrameInfo ICoreWebView2FrameInfo;
typedef interface ICoreWebView2GetFaviconCompletedHandler ICoreWebView2GetFaviconCompletedHandler;
typedef interface ICoreWebView2GetProcessExtendedInfosCompletedHandler ICoreWebView2GetProcessExtendedInfosCompletedHandler;
typedef interface ICoreWebView2HistoryChangedEventHandler ICoreWebView2HistoryChangedEventHandler;
typedef interface ICoreWebView2HttpRequestHeaders ICoreWebView2HttpRequestHeaders;
typedef interface ICoreWebView2IsDefaultDownloadDialogOpenChangedEventHandler ICoreWebView2IsDefaultDownloadDialogOpenChangedEventHandler;
typedef interface ICoreWebView2IsDocumentPlayingAudioChangedEventHandler ICoreWebView2IsDocumentPlayingAudioChangedEventHandler;
typedef interface ICoreWebView2IsMutedChangedEventHandler ICoreWebView2IsMutedChangedEventHandler;
typedef interface ICoreWebView2LaunchingExternalUriSchemeEventArgs ICoreWebView2LaunchingExternalUriSchemeEventArgs;
typedef interface ICoreWebView2LaunchingExternalUriSchemeEventHandler ICoreWebView2LaunchingExternalUriSchemeEventHandler;
typedef interface ICoreWebView2MoveFocusRequestedEventArgs ICoreWebView2MoveFocusRequestedEventArgs;
typedef interface ICoreWebView2MoveFocusRequestedEventHandler ICoreWebView2MoveFocusRequestedEventHandler;
typedef interface ICoreWebView2NavigationCompletedEventArgs ICoreWebView2NavigationCompletedEventArgs;
typedef interface ICoreWebView2NavigationCompletedEventHandler ICoreWebView2NavigationCompletedEventHandler;
typedef interface ICoreWebView2NavigationStartingEventArgs ICoreWebView2NavigationStartingEventArgs;
typedef interface ICoreWebView2NavigationStartingEventHandler ICoreWebView2NavigationStartingEventHandler;
typedef interface ICoreWebView2NewBrowserVersionAvailableEventHandler ICoreWebView2NewBrowserVersionAvailableEventHandler;
typedef interface ICoreWebView2NewWindowRequestedEventArgs ICoreWebView2NewWindowRequestedEventArgs;
typedef interface ICoreWebView2NewWindowRequestedEventHandler ICoreWebView2NewWindowRequestedEventHandler;
typedef interface ICoreWebView2NotificationReceivedEventHandler ICoreWebView2NotificationReceivedEventHandler;
typedef interface ICoreWebView2ObjectCollection ICoreWebView2ObjectCollection;
typedef interface ICoreWebView2ObjectCollectionView ICoreWebView2ObjectCollectionView;
typedef interface ICoreWebView2PermissionRequestedEventArgs ICoreWebView2PermissionRequestedEventArgs;
typedef interface ICoreWebView2PermissionRequestedEventArgs3 ICoreWebView2PermissionRequestedEventArgs3;
typedef interface ICoreWebView2PermissionRequestedEventHandler ICoreWebView2PermissionRequestedEventHandler;
typedef interface ICoreWebView2PointerInfo ICoreWebView2PointerInfo;
typedef interface ICoreWebView2PrintCompletedHandler ICoreWebView2PrintCompletedHandler;
typedef interface ICoreWebView2PrintSettings ICoreWebView2PrintSettings;
typedef interface ICoreWebView2PrintToPdfCompletedHandler ICoreWebView2PrintToPdfCompletedHandler;
typedef interface ICoreWebView2PrintToPdfStreamCompletedHandler ICoreWebView2PrintToPdfStreamCompletedHandler;
typedef interface ICoreWebView2ProcessFailedEventArgs ICoreWebView2ProcessFailedEventArgs;
typedef interface ICoreWebView2ProcessFailedEventHandler ICoreWebView2ProcessFailedEventHandler;
typedef interface ICoreWebView2ProcessInfo ICoreWebView2ProcessInfo;
typedef interface ICoreWebView2ProcessInfoCollection ICoreWebView2ProcessInfoCollection;
typedef interface ICoreWebView2ProcessInfosChangedEventHandler ICoreWebView2ProcessInfosChangedEventHandler;
typedef interface ICoreWebView2Profile ICoreWebView2Profile;
typedef interface ICoreWebView2RasterizationScaleChangedEventHandler ICoreWebView2RasterizationScaleChangedEventHandler;
typedef interface ICoreWebView2SaveAsUIShowingEventArgs ICoreWebView2SaveAsUIShowingEventArgs;
typedef interface ICoreWebView2SaveAsUIShowingEventHandler ICoreWebView2SaveAsUIShowingEventHandler;
typedef interface ICoreWebView2SaveFileSecurityCheckStartingEventHandler ICoreWebView2SaveFileSecurityCheckStartingEventHandler;
typedef interface ICoreWebView2ScreenCaptureStartingEventArgs ICoreWebView2ScreenCaptureStartingEventArgs;
typedef interface ICoreWebView2ScreenCaptureStartingEventHandler ICoreWebView2ScreenCaptureStartingEventHandler;
typedef interface ICoreWebView2ScriptDialogOpeningEventArgs ICoreWebView2ScriptDialogOpeningEventArgs;
typedef interface ICoreWebView2ScriptDialogOpeningEventHandler ICoreWebView2ScriptDialogOpeningEventHandler;
typedef interface ICoreWebView2ServerCertificateErrorDetectedEventHandler ICoreWebView2ServerCertificateErrorDetectedEventHandler;
typedef interface ICoreWebView2Settings ICoreWebView2Settings;
typedef interface ICoreWebView2Settings9 ICoreWebView2Settings9;
typedef interface ICoreWebView2SharedBuffer ICoreWebView2SharedBuffer;
typedef interface ICoreWebView2ShowSaveAsUICompletedHandler ICoreWebView2ShowSaveAsUICompletedHandler;
typedef interface ICoreWebView2SourceChangedEventHandler ICoreWebView2SourceChangedEventHandler;
typedef interface ICoreWebView2StatusBarTextChangedEventHandler ICoreWebView2StatusBarTextChangedEventHandler;
typedef interface ICoreWebView2StringCollection ICoreWebView2StringCollection;
typedef interface ICoreWebView2TrySuspendCompletedHandler ICoreWebView2TrySuspendCompletedHandler;
typedef interface ICoreWebView2WebMessageReceivedEventHandler ICoreWebView2WebMessageReceivedEventHandler;
typedef interface ICoreWebView2WebResourceRequest ICoreWebView2WebResourceRequest;
typedef interface ICoreWebView2WebResourceRequestedEventArgs ICoreWebView2WebResourceRequestedEventArgs;
typedef interface ICoreWebView2WebResourceRequestedEventHandler ICoreWebView2WebResourceRequestedEventHandler;
typedef interface ICoreWebView2WebResourceResponse ICoreWebView2WebResourceResponse;
typedef interface ICoreWebView2WebResourceResponseReceivedEventHandler ICoreWebView2WebResourceResponseReceivedEventHandler;
typedef interface ICoreWebView2WindowCloseRequestedEventHandler ICoreWebView2WindowCloseRequestedEventHandler;
typedef interface ICoreWebView2WindowFeatures ICoreWebView2WindowFeatures;
typedef interface ICoreWebView2ZoomFactorChangedEventHandler ICoreWebView2ZoomFactorChangedEventHandler;
typedef interface ICoreWebView2_28 ICoreWebView2_28;

typedef /* [v1_enum] */
enum COREWEBVIEW2_BOUNDS_MODE
    {
        COREWEBVIEW2_BOUNDS_MODE_USE_RAW_PIXELS	= 0,
        COREWEBVIEW2_BOUNDS_MODE_USE_RASTERIZATION_SCALE	= ( COREWEBVIEW2_BOUNDS_MODE_USE_RAW_PIXELS + 1 )
    } 	COREWEBVIEW2_BOUNDS_MODE;
typedef /* [v1_enum] */
enum COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT
    {
        COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG	= 0,
        COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_JPEG	= ( COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG + 1 )
    } 	COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT;
typedef /* [v1_enum] */
enum COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND
    {
        COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_COMMAND	= 0,
        COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_CHECK_BOX	= ( COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_COMMAND + 1 ) ,
        COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_RADIO	= ( COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_CHECK_BOX + 1 ) ,
        COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SEPARATOR	= ( COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_RADIO + 1 ) ,
        COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SUBMENU	= ( COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SEPARATOR + 1 )
    } 	COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND;
typedef /* [v1_enum] */
enum COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT
    {
        COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT_TOP_LEFT	= 0,
        COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT_TOP_RIGHT	= ( COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT_TOP_LEFT + 1 ) ,
        COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT_BOTTOM_LEFT	= ( COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT_TOP_RIGHT + 1 ) ,
        COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT_BOTTOM_RIGHT	= ( COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT_BOTTOM_LEFT + 1 )
    } 	COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT;
typedef /* [v1_enum] */
enum COREWEBVIEW2_FAVICON_IMAGE_FORMAT
    {
        COREWEBVIEW2_FAVICON_IMAGE_FORMAT_PNG	= 0,
        COREWEBVIEW2_FAVICON_IMAGE_FORMAT_JPEG	= ( COREWEBVIEW2_FAVICON_IMAGE_FORMAT_PNG + 1 )
    } 	COREWEBVIEW2_FAVICON_IMAGE_FORMAT;
typedef /* [v1_enum] */
enum COREWEBVIEW2_FILE_SYSTEM_HANDLE_PERMISSION
    {
        COREWEBVIEW2_FILE_SYSTEM_HANDLE_PERMISSION_READ_ONLY	= 0,
        COREWEBVIEW2_FILE_SYSTEM_HANDLE_PERMISSION_READ_WRITE	= ( COREWEBVIEW2_FILE_SYSTEM_HANDLE_PERMISSION_READ_ONLY + 1 )
    } 	COREWEBVIEW2_FILE_SYSTEM_HANDLE_PERMISSION;
typedef /* [v1_enum] */
enum COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND
    {
        COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY	= 0,
        COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_ALLOW	= ( COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY + 1 ) ,
        COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY_CORS	= ( COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_ALLOW + 1 )
    } 	COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND;
typedef /* [v1_enum] */
enum COREWEBVIEW2_KEY_EVENT_KIND
    {
        COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN	= 0,
        COREWEBVIEW2_KEY_EVENT_KIND_KEY_UP	= ( COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN + 1 ) ,
        COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN	= ( COREWEBVIEW2_KEY_EVENT_KIND_KEY_UP + 1 ) ,
        COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_UP	= ( COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN + 1 )
    } 	COREWEBVIEW2_KEY_EVENT_KIND;
typedef /* [v1_enum] */
enum COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL
    {
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL	= 0,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW	= ( COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL + 1 )
    } 	COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL;
typedef /* [v1_enum] */
enum COREWEBVIEW2_MOVE_FOCUS_REASON
    {
        COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC	= 0,
        COREWEBVIEW2_MOVE_FOCUS_REASON_NEXT	= ( COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC + 1 ) ,
        COREWEBVIEW2_MOVE_FOCUS_REASON_PREVIOUS	= ( COREWEBVIEW2_MOVE_FOCUS_REASON_NEXT + 1 )
    } 	COREWEBVIEW2_MOVE_FOCUS_REASON;
typedef /* [v1_enum] */
enum COREWEBVIEW2_PDF_TOOLBAR_ITEMS
    {
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_NONE	= 0,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_SAVE	= 0x1,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_PRINT	= 0x2,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_SAVE_AS	= 0x4,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_ZOOM_IN	= 0x8,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_ZOOM_OUT	= 0x10,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_ROTATE	= 0x20,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_FIT_PAGE	= 0x40,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_PAGE_LAYOUT	= 0x80,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_BOOKMARKS	= 0x100,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_PAGE_SELECTOR	= 0x200,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_SEARCH	= 0x400,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_FULL_SCREEN	= 0x800,
        COREWEBVIEW2_PDF_TOOLBAR_ITEMS_MORE_SETTINGS	= 0x1000
    } 	COREWEBVIEW2_PDF_TOOLBAR_ITEMS;
typedef /* [v1_enum] */
enum COREWEBVIEW2_PERMISSION_KIND
    {
        COREWEBVIEW2_PERMISSION_KIND_UNKNOWN_PERMISSION	= 0,
        COREWEBVIEW2_PERMISSION_KIND_MICROPHONE	= ( COREWEBVIEW2_PERMISSION_KIND_UNKNOWN_PERMISSION + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_CAMERA	= ( COREWEBVIEW2_PERMISSION_KIND_MICROPHONE + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_GEOLOCATION	= ( COREWEBVIEW2_PERMISSION_KIND_CAMERA + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_NOTIFICATIONS	= ( COREWEBVIEW2_PERMISSION_KIND_GEOLOCATION + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_OTHER_SENSORS	= ( COREWEBVIEW2_PERMISSION_KIND_NOTIFICATIONS + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_CLIPBOARD_READ	= ( COREWEBVIEW2_PERMISSION_KIND_OTHER_SENSORS + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_MULTIPLE_AUTOMATIC_DOWNLOADS	= ( COREWEBVIEW2_PERMISSION_KIND_CLIPBOARD_READ + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_FILE_READ_WRITE	= ( COREWEBVIEW2_PERMISSION_KIND_MULTIPLE_AUTOMATIC_DOWNLOADS + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_AUTOPLAY	= ( COREWEBVIEW2_PERMISSION_KIND_FILE_READ_WRITE + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_LOCAL_FONTS	= ( COREWEBVIEW2_PERMISSION_KIND_AUTOPLAY + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_MIDI_SYSTEM_EXCLUSIVE_MESSAGES	= ( COREWEBVIEW2_PERMISSION_KIND_LOCAL_FONTS + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_WINDOW_MANAGEMENT	= ( COREWEBVIEW2_PERMISSION_KIND_MIDI_SYSTEM_EXCLUSIVE_MESSAGES + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_PERSISTENT_STORAGE	= ( COREWEBVIEW2_PERMISSION_KIND_WINDOW_MANAGEMENT + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_LOCAL_NETWORK	= ( COREWEBVIEW2_PERMISSION_KIND_PERSISTENT_STORAGE + 1 ) ,
        COREWEBVIEW2_PERMISSION_KIND_LOOPBACK_NETWORK	= ( COREWEBVIEW2_PERMISSION_KIND_LOCAL_NETWORK + 1 )
    } 	COREWEBVIEW2_PERMISSION_KIND;
typedef /* [v1_enum] */
enum COREWEBVIEW2_PERMISSION_STATE
    {
        COREWEBVIEW2_PERMISSION_STATE_DEFAULT	= 0,
        COREWEBVIEW2_PERMISSION_STATE_ALLOW	= ( COREWEBVIEW2_PERMISSION_STATE_DEFAULT + 1 ) ,
        COREWEBVIEW2_PERMISSION_STATE_DENY	= ( COREWEBVIEW2_PERMISSION_STATE_ALLOW + 1 )
    } 	COREWEBVIEW2_PERMISSION_STATE;
typedef /* [v1_enum] */
enum COREWEBVIEW2_PRINT_DIALOG_KIND
    {
        COREWEBVIEW2_PRINT_DIALOG_KIND_BROWSER	= 0,
        COREWEBVIEW2_PRINT_DIALOG_KIND_SYSTEM	= ( COREWEBVIEW2_PRINT_DIALOG_KIND_BROWSER + 1 )
    } 	COREWEBVIEW2_PRINT_DIALOG_KIND;
typedef /* [v1_enum] */
enum COREWEBVIEW2_PROCESS_FAILED_KIND
    {
        COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED	= 0,
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED	= ( COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED + 1 ) ,
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE	= ( COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED + 1 ) ,
        COREWEBVIEW2_PROCESS_FAILED_KIND_FRAME_RENDER_PROCESS_EXITED	= ( COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE + 1 ) ,
        COREWEBVIEW2_PROCESS_FAILED_KIND_UTILITY_PROCESS_EXITED	= ( COREWEBVIEW2_PROCESS_FAILED_KIND_FRAME_RENDER_PROCESS_EXITED + 1 ) ,
        COREWEBVIEW2_PROCESS_FAILED_KIND_SANDBOX_HELPER_PROCESS_EXITED	= ( COREWEBVIEW2_PROCESS_FAILED_KIND_UTILITY_PROCESS_EXITED + 1 ) ,
        COREWEBVIEW2_PROCESS_FAILED_KIND_GPU_PROCESS_EXITED	= ( COREWEBVIEW2_PROCESS_FAILED_KIND_SANDBOX_HELPER_PROCESS_EXITED + 1 ) ,
        COREWEBVIEW2_PROCESS_FAILED_KIND_PPAPI_PLUGIN_PROCESS_EXITED	= ( COREWEBVIEW2_PROCESS_FAILED_KIND_GPU_PROCESS_EXITED + 1 ) ,
        COREWEBVIEW2_PROCESS_FAILED_KIND_PPAPI_BROKER_PROCESS_EXITED	= ( COREWEBVIEW2_PROCESS_FAILED_KIND_PPAPI_PLUGIN_PROCESS_EXITED + 1 ) ,
        COREWEBVIEW2_PROCESS_FAILED_KIND_UNKNOWN_PROCESS_EXITED	= ( COREWEBVIEW2_PROCESS_FAILED_KIND_PPAPI_BROKER_PROCESS_EXITED + 1 )
    } 	COREWEBVIEW2_PROCESS_FAILED_KIND;
typedef /* [v1_enum] */
enum COREWEBVIEW2_PROCESS_KIND
    {
        COREWEBVIEW2_PROCESS_KIND_BROWSER	= 0,
        COREWEBVIEW2_PROCESS_KIND_RENDERER	= ( COREWEBVIEW2_PROCESS_KIND_BROWSER + 1 ) ,
        COREWEBVIEW2_PROCESS_KIND_UTILITY	= ( COREWEBVIEW2_PROCESS_KIND_RENDERER + 1 ) ,
        COREWEBVIEW2_PROCESS_KIND_SANDBOX_HELPER	= ( COREWEBVIEW2_PROCESS_KIND_UTILITY + 1 ) ,
        COREWEBVIEW2_PROCESS_KIND_GPU	= ( COREWEBVIEW2_PROCESS_KIND_SANDBOX_HELPER + 1 ) ,
        COREWEBVIEW2_PROCESS_KIND_PPAPI_PLUGIN	= ( COREWEBVIEW2_PROCESS_KIND_GPU + 1 ) ,
        COREWEBVIEW2_PROCESS_KIND_PPAPI_BROKER	= ( COREWEBVIEW2_PROCESS_KIND_PPAPI_PLUGIN + 1 )
    } 	COREWEBVIEW2_PROCESS_KIND;
typedef /* [v1_enum] */
enum COREWEBVIEW2_SAVE_AS_KIND
    {
        COREWEBVIEW2_SAVE_AS_KIND_DEFAULT	= 0,
        COREWEBVIEW2_SAVE_AS_KIND_HTML_ONLY	= ( COREWEBVIEW2_SAVE_AS_KIND_DEFAULT + 1 ) ,
        COREWEBVIEW2_SAVE_AS_KIND_SINGLE_FILE	= ( COREWEBVIEW2_SAVE_AS_KIND_HTML_ONLY + 1 ) ,
        COREWEBVIEW2_SAVE_AS_KIND_COMPLETE	= ( COREWEBVIEW2_SAVE_AS_KIND_SINGLE_FILE + 1 )
    } 	COREWEBVIEW2_SAVE_AS_KIND;
typedef /* [v1_enum] */
enum COREWEBVIEW2_SCRIPT_DIALOG_KIND
    {
        COREWEBVIEW2_SCRIPT_DIALOG_KIND_ALERT	= 0,
        COREWEBVIEW2_SCRIPT_DIALOG_KIND_CONFIRM	= ( COREWEBVIEW2_SCRIPT_DIALOG_KIND_ALERT + 1 ) ,
        COREWEBVIEW2_SCRIPT_DIALOG_KIND_PROMPT	= ( COREWEBVIEW2_SCRIPT_DIALOG_KIND_CONFIRM + 1 ) ,
        COREWEBVIEW2_SCRIPT_DIALOG_KIND_BEFOREUNLOAD	= ( COREWEBVIEW2_SCRIPT_DIALOG_KIND_PROMPT + 1 )
    } 	COREWEBVIEW2_SCRIPT_DIALOG_KIND;
typedef /* [v1_enum] */
enum COREWEBVIEW2_SHARED_BUFFER_ACCESS
    {
        COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_ONLY	= 0,
        COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_WRITE	= ( COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_ONLY + 1 )
    } 	COREWEBVIEW2_SHARED_BUFFER_ACCESS;
typedef /* [v1_enum] */
enum COREWEBVIEW2_WEB_ERROR_STATUS
    {
        COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN	= 0,
        COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_COMMON_NAME_IS_INCORRECT	= ( COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_EXPIRED	= ( COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_COMMON_NAME_IS_INCORRECT + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_CLIENT_CERTIFICATE_CONTAINS_ERRORS	= ( COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_EXPIRED + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_REVOKED	= ( COREWEBVIEW2_WEB_ERROR_STATUS_CLIENT_CERTIFICATE_CONTAINS_ERRORS + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_IS_INVALID	= ( COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_REVOKED + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_SERVER_UNREACHABLE	= ( COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_IS_INVALID + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_TIMEOUT	= ( COREWEBVIEW2_WEB_ERROR_STATUS_SERVER_UNREACHABLE + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_ERROR_HTTP_INVALID_SERVER_RESPONSE	= ( COREWEBVIEW2_WEB_ERROR_STATUS_TIMEOUT + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED	= ( COREWEBVIEW2_WEB_ERROR_STATUS_ERROR_HTTP_INVALID_SERVER_RESPONSE + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_RESET	= ( COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_DISCONNECTED	= ( COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_RESET + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_CANNOT_CONNECT	= ( COREWEBVIEW2_WEB_ERROR_STATUS_DISCONNECTED + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_HOST_NAME_NOT_RESOLVED	= ( COREWEBVIEW2_WEB_ERROR_STATUS_CANNOT_CONNECT + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED	= ( COREWEBVIEW2_WEB_ERROR_STATUS_HOST_NAME_NOT_RESOLVED + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_REDIRECT_FAILED	= ( COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_UNEXPECTED_ERROR	= ( COREWEBVIEW2_WEB_ERROR_STATUS_REDIRECT_FAILED + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_VALID_AUTHENTICATION_CREDENTIALS_REQUIRED	= ( COREWEBVIEW2_WEB_ERROR_STATUS_UNEXPECTED_ERROR + 1 ) ,
        COREWEBVIEW2_WEB_ERROR_STATUS_VALID_PROXY_AUTHENTICATION_REQUIRED	= ( COREWEBVIEW2_WEB_ERROR_STATUS_VALID_AUTHENTICATION_CREDENTIALS_REQUIRED + 1 )
    } 	COREWEBVIEW2_WEB_ERROR_STATUS;
typedef /* [v1_enum] */
enum COREWEBVIEW2_WEB_RESOURCE_CONTEXT
    {
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL	= 0,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_STYLESHEET	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_IMAGE	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_STYLESHEET + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_MEDIA	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_IMAGE + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FONT	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_MEDIA + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_SCRIPT	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FONT + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_XML_HTTP_REQUEST	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_SCRIPT + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FETCH	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_XML_HTTP_REQUEST + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_TEXT_TRACK	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FETCH + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_EVENT_SOURCE	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_TEXT_TRACK + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_WEBSOCKET	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_EVENT_SOURCE + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_MANIFEST	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_WEBSOCKET + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_SIGNED_EXCHANGE	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_MANIFEST + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_PING	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_SIGNED_EXCHANGE + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_CSP_VIOLATION_REPORT	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_PING + 1 ) ,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_OTHER	= ( COREWEBVIEW2_WEB_RESOURCE_CONTEXT_CSP_VIOLATION_REPORT + 1 )
    } 	COREWEBVIEW2_WEB_RESOURCE_CONTEXT;
typedef /* [v1_enum] */
enum COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS
    {
        COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_NONE	= 0,
        COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_DOCUMENT	= 0x1,
        COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_SHARED_WORKER	= 0x2,
        COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_SERVICE_WORKER	= 0x4,
        COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL	= 0xffffffff
    } 	COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS;
typedef struct COREWEBVIEW2_COLOR
    {
    BYTE A;
    BYTE R;
    BYTE G;
    BYTE B;
    } 	COREWEBVIEW2_COLOR;
typedef struct COREWEBVIEW2_PHYSICAL_KEY_STATUS
    {
    UINT32 RepeatCount;
    UINT32 ScanCode;
    BOOL IsExtendedKey;
    BOOL IsMenuKeyDown;
    BOOL WasKeyDown;
    BOOL IsKeyReleased;
    } 	COREWEBVIEW2_PHYSICAL_KEY_STATUS;

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2 = {0x76eceacb,0x0462,0x4d94,{0xac,0x83,0x42,0x3a,0x67,0x93,0x77,0x5e}};
    typedef struct ICoreWebView2Vtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2 * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2 * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2 * This);
         HRESULT ( STDMETHODCALLTYPE *get_Settings )(
            ICoreWebView2 * This,
             ICoreWebView2Settings **settings);
         HRESULT ( STDMETHODCALLTYPE *get_Source )(
            ICoreWebView2 * This,
             LPWSTR *uri);
        HRESULT ( STDMETHODCALLTYPE *Navigate )(
            ICoreWebView2 * This,
             LPCWSTR uri);
        HRESULT ( STDMETHODCALLTYPE *NavigateToString )(
            ICoreWebView2 * This,
             LPCWSTR htmlContent);
        HRESULT ( STDMETHODCALLTYPE *add_NavigationStarting )(
            ICoreWebView2 * This,
             ICoreWebView2NavigationStartingEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NavigationStarting )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_ContentLoading )(
            ICoreWebView2 * This,
             ICoreWebView2ContentLoadingEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ContentLoading )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_SourceChanged )(
            ICoreWebView2 * This,
             ICoreWebView2SourceChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_SourceChanged )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_HistoryChanged )(
            ICoreWebView2 * This,
             ICoreWebView2HistoryChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_HistoryChanged )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_NavigationCompleted )(
            ICoreWebView2 * This,
             ICoreWebView2NavigationCompletedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NavigationCompleted )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_FrameNavigationStarting )(
            ICoreWebView2 * This,
             ICoreWebView2NavigationStartingEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_FrameNavigationStarting )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_FrameNavigationCompleted )(
            ICoreWebView2 * This,
             ICoreWebView2NavigationCompletedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_FrameNavigationCompleted )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_ScriptDialogOpening )(
            ICoreWebView2 * This,
             ICoreWebView2ScriptDialogOpeningEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ScriptDialogOpening )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_PermissionRequested )(
            ICoreWebView2 * This,
             ICoreWebView2PermissionRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_PermissionRequested )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_ProcessFailed )(
            ICoreWebView2 * This,
             ICoreWebView2ProcessFailedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ProcessFailed )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *AddScriptToExecuteOnDocumentCreated )(
            ICoreWebView2 * This,
             LPCWSTR javaScript,
             ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *RemoveScriptToExecuteOnDocumentCreated )(
            ICoreWebView2 * This,
             LPCWSTR id);
        HRESULT ( STDMETHODCALLTYPE *ExecuteScript )(
            ICoreWebView2 * This,
             LPCWSTR javaScript,
             ICoreWebView2ExecuteScriptCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CapturePreview )(
            ICoreWebView2 * This,
             COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT imageFormat,
             IStream *imageStream,
             ICoreWebView2CapturePreviewCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *Reload )(
            ICoreWebView2 * This);
        HRESULT ( STDMETHODCALLTYPE *PostWebMessageAsJson )(
            ICoreWebView2 * This,
             LPCWSTR webMessageAsJson);
        HRESULT ( STDMETHODCALLTYPE *PostWebMessageAsString )(
            ICoreWebView2 * This,
             LPCWSTR webMessageAsString);
        HRESULT ( STDMETHODCALLTYPE *add_WebMessageReceived )(
            ICoreWebView2 * This,
             ICoreWebView2WebMessageReceivedEventHandler *handler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_WebMessageReceived )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *CallDevToolsProtocolMethod )(
            ICoreWebView2 * This,
             LPCWSTR methodName,
             LPCWSTR parametersAsJson,
             ICoreWebView2CallDevToolsProtocolMethodCompletedHandler *handler);
         HRESULT ( STDMETHODCALLTYPE *get_BrowserProcessId )(
            ICoreWebView2 * This,
             UINT32 *value);
         HRESULT ( STDMETHODCALLTYPE *get_CanGoBack )(
            ICoreWebView2 * This,
             BOOL *canGoBack);
         HRESULT ( STDMETHODCALLTYPE *get_CanGoForward )(
            ICoreWebView2 * This,
             BOOL *canGoForward);
        HRESULT ( STDMETHODCALLTYPE *GoBack )(
            ICoreWebView2 * This);
        HRESULT ( STDMETHODCALLTYPE *GoForward )(
            ICoreWebView2 * This);
        HRESULT ( STDMETHODCALLTYPE *GetDevToolsProtocolEventReceiver )(
            ICoreWebView2 * This,
             LPCWSTR eventName,
             ICoreWebView2DevToolsProtocolEventReceiver **receiver);
        HRESULT ( STDMETHODCALLTYPE *Stop )(
            ICoreWebView2 * This);
        HRESULT ( STDMETHODCALLTYPE *add_NewWindowRequested )(
            ICoreWebView2 * This,
             ICoreWebView2NewWindowRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NewWindowRequested )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_DocumentTitleChanged )(
            ICoreWebView2 * This,
             ICoreWebView2DocumentTitleChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_DocumentTitleChanged )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_DocumentTitle )(
            ICoreWebView2 * This,
             LPWSTR *title);
        HRESULT ( STDMETHODCALLTYPE *AddHostObjectToScript )(
            ICoreWebView2 * This,
             LPCWSTR name,
             VARIANT *object);
        HRESULT ( STDMETHODCALLTYPE *RemoveHostObjectFromScript )(
            ICoreWebView2 * This,
             LPCWSTR name);
        HRESULT ( STDMETHODCALLTYPE *OpenDevToolsWindow )(
            ICoreWebView2 * This);
        HRESULT ( STDMETHODCALLTYPE *add_ContainsFullScreenElementChanged )(
            ICoreWebView2 * This,
             ICoreWebView2ContainsFullScreenElementChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ContainsFullScreenElementChanged )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_ContainsFullScreenElement )(
            ICoreWebView2 * This,
             BOOL *containsFullScreenElement);
        HRESULT ( STDMETHODCALLTYPE *add_WebResourceRequested )(
            ICoreWebView2 * This,
             ICoreWebView2WebResourceRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_WebResourceRequested )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *AddWebResourceRequestedFilter )(
            ICoreWebView2 * This,
             const LPCWSTR uri,
             const COREWEBVIEW2_WEB_RESOURCE_CONTEXT resourceContext);
        HRESULT ( STDMETHODCALLTYPE *RemoveWebResourceRequestedFilter )(
            ICoreWebView2 * This,
             const LPCWSTR uri,
             const COREWEBVIEW2_WEB_RESOURCE_CONTEXT resourceContext);
        HRESULT ( STDMETHODCALLTYPE *add_WindowCloseRequested )(
            ICoreWebView2 * This,
             ICoreWebView2WindowCloseRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_WindowCloseRequested )(
            ICoreWebView2 * This,
             EventRegistrationToken token);
        END_INTERFACE
    } ICoreWebView2Vtbl;
    interface ICoreWebView2
    {
        CONST_VTBL struct ICoreWebView2Vtbl *lpVtbl;
    };
#define ICoreWebView2_get_BrowserProcessId(This,value)	\
    ( (This)->lpVtbl -> get_BrowserProcessId(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ContentLoadingEventHandler = {0x364471e7,0xf2be,0x4910,{0xbd,0xba,0xd7,0x20,0x77,0xd5,0x1c,0x4b}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2NavigationCompletedEventHandler = {0xd33a35bf,0x1c49,0x4f98,{0x93,0xab,0x00,0x6e,0x05,0x33,0xfe,0x1c}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2NavigationStartingEventHandler = {0x9adbe429,0xf36d,0x432b,{0x9d,0xdc,0xf8,0x88,0x1f,0xbd,0x76,0xe3}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2NewWindowRequestedEventHandler = {0xd4c185fe,0xc81c,0x4989,{0x97,0xaf,0x2d,0x3f,0xa7,0xab,0x56,0x51}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2PermissionRequestedEventHandler = {0x15e1c6a3,0xc72a,0x4df3,{0x91,0xd7,0xd0,0x97,0xfb,0xec,0x6b,0xfd}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ProcessFailedEventHandler = {0x79e0aea4,0x990b,0x42d9,{0xaa,0x1d,0x0f,0xcc,0x2e,0x5b,0xc7,0xf1}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ScriptDialogOpeningEventHandler = {0xef381bf9,0xafa8,0x4e37,{0x91,0xc4,0x8a,0xc4,0x85,0x24,0xbd,0xfb}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2WebResourceRequestedEventHandler = {0xab00b74c,0x15f1,0x4646,{0x80,0xe8,0xe7,0x63,0x41,0xd2,0x5d,0x71}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler = {0xb99369f3,0x9b11,0x47b5,{0xbc,0x6f,0x8e,0x78,0x95,0xfc,0xea,0x17}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2CallDevToolsProtocolMethodCompletedHandler = {0x5c4889f0,0x5ef6,0x4c5a,{0x95,0x2c,0xd8,0xf1,0xb9,0x2d,0x05,0x74}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2DownloadStartingEventHandler = {0xefedc989,0xc396,0x41ca,{0x83,0xf7,0x07,0xf8,0x45,0xa5,0x57,0x24}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ClientCertificateRequestedEventHandler = {0xd7175ba2,0xbcc3,0x11eb,{0x85,0x29,0x02,0x42,0xac,0x13,0x00,0x03}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2BasicAuthenticationRequestedEventHandler = {0x58b4d6c2,0x18d4,0x497e,{0xb3,0x9b,0x9a,0x96,0x53,0x3f,0xa2,0x78}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2LaunchingExternalUriSchemeEventHandler = {0x74f712e0,0x8165,0x43a9,{0xa1,0x3f,0x0c,0xce,0x59,0x7e,0x75,0xdf}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2SaveAsUIShowingEventHandler = {0x6baa177e,0x3a2e,0x5ccf,{0x9a,0x13,0xfa,0xd6,0x76,0xcd,0x05,0x22}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ScreenCaptureStartingEventHandler = {0xe24ff05a,0x1db5,0x59d9,{0x89,0xf3,0x3c,0x86,0x42,0x68,0xdb,0x4a}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2_28 = {0x62e50381,0x5bf5,0x51a8,{0xaa,0xe0,0xf2,0x0a,0x3a,0x9c,0x8a,0x90}};
    typedef struct ICoreWebView2_28Vtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2_28 * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2_28 * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2_28 * This);
         HRESULT ( STDMETHODCALLTYPE *get_Settings )(
            ICoreWebView2_28 * This,
             ICoreWebView2Settings **settings);
         HRESULT ( STDMETHODCALLTYPE *get_Source )(
            ICoreWebView2_28 * This,
             LPWSTR *uri);
        HRESULT ( STDMETHODCALLTYPE *Navigate )(
            ICoreWebView2_28 * This,
             LPCWSTR uri);
        HRESULT ( STDMETHODCALLTYPE *NavigateToString )(
            ICoreWebView2_28 * This,
             LPCWSTR htmlContent);
        HRESULT ( STDMETHODCALLTYPE *add_NavigationStarting )(
            ICoreWebView2_28 * This,
             ICoreWebView2NavigationStartingEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NavigationStarting )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_ContentLoading )(
            ICoreWebView2_28 * This,
             ICoreWebView2ContentLoadingEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ContentLoading )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_SourceChanged )(
            ICoreWebView2_28 * This,
             ICoreWebView2SourceChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_SourceChanged )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_HistoryChanged )(
            ICoreWebView2_28 * This,
             ICoreWebView2HistoryChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_HistoryChanged )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_NavigationCompleted )(
            ICoreWebView2_28 * This,
             ICoreWebView2NavigationCompletedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NavigationCompleted )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_FrameNavigationStarting )(
            ICoreWebView2_28 * This,
             ICoreWebView2NavigationStartingEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_FrameNavigationStarting )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_FrameNavigationCompleted )(
            ICoreWebView2_28 * This,
             ICoreWebView2NavigationCompletedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_FrameNavigationCompleted )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_ScriptDialogOpening )(
            ICoreWebView2_28 * This,
             ICoreWebView2ScriptDialogOpeningEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ScriptDialogOpening )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_PermissionRequested )(
            ICoreWebView2_28 * This,
             ICoreWebView2PermissionRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_PermissionRequested )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_ProcessFailed )(
            ICoreWebView2_28 * This,
             ICoreWebView2ProcessFailedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ProcessFailed )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *AddScriptToExecuteOnDocumentCreated )(
            ICoreWebView2_28 * This,
             LPCWSTR javaScript,
             ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *RemoveScriptToExecuteOnDocumentCreated )(
            ICoreWebView2_28 * This,
             LPCWSTR id);
        HRESULT ( STDMETHODCALLTYPE *ExecuteScript )(
            ICoreWebView2_28 * This,
             LPCWSTR javaScript,
             ICoreWebView2ExecuteScriptCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CapturePreview )(
            ICoreWebView2_28 * This,
             COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT imageFormat,
             IStream *imageStream,
             ICoreWebView2CapturePreviewCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *Reload )(
            ICoreWebView2_28 * This);
        HRESULT ( STDMETHODCALLTYPE *PostWebMessageAsJson )(
            ICoreWebView2_28 * This,
             LPCWSTR webMessageAsJson);
        HRESULT ( STDMETHODCALLTYPE *PostWebMessageAsString )(
            ICoreWebView2_28 * This,
             LPCWSTR webMessageAsString);
        HRESULT ( STDMETHODCALLTYPE *add_WebMessageReceived )(
            ICoreWebView2_28 * This,
             ICoreWebView2WebMessageReceivedEventHandler *handler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_WebMessageReceived )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *CallDevToolsProtocolMethod )(
            ICoreWebView2_28 * This,
             LPCWSTR methodName,
             LPCWSTR parametersAsJson,
             ICoreWebView2CallDevToolsProtocolMethodCompletedHandler *handler);
         HRESULT ( STDMETHODCALLTYPE *get_BrowserProcessId )(
            ICoreWebView2_28 * This,
             UINT32 *value);
         HRESULT ( STDMETHODCALLTYPE *get_CanGoBack )(
            ICoreWebView2_28 * This,
             BOOL *canGoBack);
         HRESULT ( STDMETHODCALLTYPE *get_CanGoForward )(
            ICoreWebView2_28 * This,
             BOOL *canGoForward);
        HRESULT ( STDMETHODCALLTYPE *GoBack )(
            ICoreWebView2_28 * This);
        HRESULT ( STDMETHODCALLTYPE *GoForward )(
            ICoreWebView2_28 * This);
        HRESULT ( STDMETHODCALLTYPE *GetDevToolsProtocolEventReceiver )(
            ICoreWebView2_28 * This,
             LPCWSTR eventName,
             ICoreWebView2DevToolsProtocolEventReceiver **receiver);
        HRESULT ( STDMETHODCALLTYPE *Stop )(
            ICoreWebView2_28 * This);
        HRESULT ( STDMETHODCALLTYPE *add_NewWindowRequested )(
            ICoreWebView2_28 * This,
             ICoreWebView2NewWindowRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NewWindowRequested )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_DocumentTitleChanged )(
            ICoreWebView2_28 * This,
             ICoreWebView2DocumentTitleChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_DocumentTitleChanged )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_DocumentTitle )(
            ICoreWebView2_28 * This,
             LPWSTR *title);
        HRESULT ( STDMETHODCALLTYPE *AddHostObjectToScript )(
            ICoreWebView2_28 * This,
             LPCWSTR name,
             VARIANT *object);
        HRESULT ( STDMETHODCALLTYPE *RemoveHostObjectFromScript )(
            ICoreWebView2_28 * This,
             LPCWSTR name);
        HRESULT ( STDMETHODCALLTYPE *OpenDevToolsWindow )(
            ICoreWebView2_28 * This);
        HRESULT ( STDMETHODCALLTYPE *add_ContainsFullScreenElementChanged )(
            ICoreWebView2_28 * This,
             ICoreWebView2ContainsFullScreenElementChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ContainsFullScreenElementChanged )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_ContainsFullScreenElement )(
            ICoreWebView2_28 * This,
             BOOL *containsFullScreenElement);
        HRESULT ( STDMETHODCALLTYPE *add_WebResourceRequested )(
            ICoreWebView2_28 * This,
             ICoreWebView2WebResourceRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_WebResourceRequested )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *AddWebResourceRequestedFilter )(
            ICoreWebView2_28 * This,
             const LPCWSTR uri,
             const COREWEBVIEW2_WEB_RESOURCE_CONTEXT resourceContext);
        HRESULT ( STDMETHODCALLTYPE *RemoveWebResourceRequestedFilter )(
            ICoreWebView2_28 * This,
             const LPCWSTR uri,
             const COREWEBVIEW2_WEB_RESOURCE_CONTEXT resourceContext);
        HRESULT ( STDMETHODCALLTYPE *add_WindowCloseRequested )(
            ICoreWebView2_28 * This,
             ICoreWebView2WindowCloseRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_WindowCloseRequested )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_WebResourceResponseReceived )(
            ICoreWebView2_28 * This,
             ICoreWebView2WebResourceResponseReceivedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_WebResourceResponseReceived )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *NavigateWithWebResourceRequest )(
            ICoreWebView2_28 * This,
             ICoreWebView2WebResourceRequest *request);
        HRESULT ( STDMETHODCALLTYPE *add_DOMContentLoaded )(
            ICoreWebView2_28 * This,
             ICoreWebView2DOMContentLoadedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_DOMContentLoaded )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_CookieManager )(
            ICoreWebView2_28 * This,
             ICoreWebView2CookieManager **cookieManager);
         HRESULT ( STDMETHODCALLTYPE *get_Environment )(
            ICoreWebView2_28 * This,
             ICoreWebView2Environment **environment);
        HRESULT ( STDMETHODCALLTYPE *TrySuspend )(
            ICoreWebView2_28 * This,
             ICoreWebView2TrySuspendCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *Resume )(
            ICoreWebView2_28 * This);
         HRESULT ( STDMETHODCALLTYPE *get_IsSuspended )(
            ICoreWebView2_28 * This,
             BOOL *isSuspended);
        HRESULT ( STDMETHODCALLTYPE *SetVirtualHostNameToFolderMapping )(
            ICoreWebView2_28 * This,
             LPCWSTR hostName,
             LPCWSTR folderPath,
             COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND accessKind);
        HRESULT ( STDMETHODCALLTYPE *ClearVirtualHostNameToFolderMapping )(
            ICoreWebView2_28 * This,
             LPCWSTR hostName);
        HRESULT ( STDMETHODCALLTYPE *add_FrameCreated )(
            ICoreWebView2_28 * This,
             ICoreWebView2FrameCreatedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_FrameCreated )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_DownloadStarting )(
            ICoreWebView2_28 * This,
             ICoreWebView2DownloadStartingEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_DownloadStarting )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_ClientCertificateRequested )(
            ICoreWebView2_28 * This,
             ICoreWebView2ClientCertificateRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ClientCertificateRequested )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *OpenTaskManagerWindow )(
            ICoreWebView2_28 * This);
        HRESULT ( STDMETHODCALLTYPE *PrintToPdf )(
            ICoreWebView2_28 * This,
             LPCWSTR ResultFilePath,
             ICoreWebView2PrintSettings *printSettings,
             ICoreWebView2PrintToPdfCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *add_IsMutedChanged )(
            ICoreWebView2_28 * This,
             ICoreWebView2IsMutedChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_IsMutedChanged )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_IsMuted )(
            ICoreWebView2_28 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_IsMuted )(
            ICoreWebView2_28 * This,
             BOOL value);
        HRESULT ( STDMETHODCALLTYPE *add_IsDocumentPlayingAudioChanged )(
            ICoreWebView2_28 * This,
             ICoreWebView2IsDocumentPlayingAudioChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_IsDocumentPlayingAudioChanged )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_IsDocumentPlayingAudio )(
            ICoreWebView2_28 * This,
             BOOL *value);
        HRESULT ( STDMETHODCALLTYPE *add_IsDefaultDownloadDialogOpenChanged )(
            ICoreWebView2_28 * This,
             ICoreWebView2IsDefaultDownloadDialogOpenChangedEventHandler *handler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_IsDefaultDownloadDialogOpenChanged )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_IsDefaultDownloadDialogOpen )(
            ICoreWebView2_28 * This,
             BOOL *value);
        HRESULT ( STDMETHODCALLTYPE *OpenDefaultDownloadDialog )(
            ICoreWebView2_28 * This);
        HRESULT ( STDMETHODCALLTYPE *CloseDefaultDownloadDialog )(
            ICoreWebView2_28 * This);
         HRESULT ( STDMETHODCALLTYPE *get_DefaultDownloadDialogCornerAlignment )(
            ICoreWebView2_28 * This,
             COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT *value);
         HRESULT ( STDMETHODCALLTYPE *put_DefaultDownloadDialogCornerAlignment )(
            ICoreWebView2_28 * This,
             COREWEBVIEW2_DEFAULT_DOWNLOAD_DIALOG_CORNER_ALIGNMENT value);
         HRESULT ( STDMETHODCALLTYPE *get_DefaultDownloadDialogMargin )(
            ICoreWebView2_28 * This,
             POINT *value);
         HRESULT ( STDMETHODCALLTYPE *put_DefaultDownloadDialogMargin )(
            ICoreWebView2_28 * This,
             POINT value);
        HRESULT ( STDMETHODCALLTYPE *add_BasicAuthenticationRequested )(
            ICoreWebView2_28 * This,
             ICoreWebView2BasicAuthenticationRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_BasicAuthenticationRequested )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *CallDevToolsProtocolMethodForSession )(
            ICoreWebView2_28 * This,
             LPCWSTR sessionId,
             LPCWSTR methodName,
             LPCWSTR parametersAsJson,
             ICoreWebView2CallDevToolsProtocolMethodCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *add_ContextMenuRequested )(
            ICoreWebView2_28 * This,
             ICoreWebView2ContextMenuRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ContextMenuRequested )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_StatusBarTextChanged )(
            ICoreWebView2_28 * This,
             ICoreWebView2StatusBarTextChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_StatusBarTextChanged )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_StatusBarText )(
            ICoreWebView2_28 * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *get_Profile )(
            ICoreWebView2_28 * This,
             ICoreWebView2Profile **value);
        HRESULT ( STDMETHODCALLTYPE *add_ServerCertificateErrorDetected )(
            ICoreWebView2_28 * This,
             ICoreWebView2ServerCertificateErrorDetectedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ServerCertificateErrorDetected )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *ClearServerCertificateErrorActions )(
            ICoreWebView2_28 * This,
             ICoreWebView2ClearServerCertificateErrorActionsCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *add_FaviconChanged )(
            ICoreWebView2_28 * This,
             ICoreWebView2FaviconChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_FaviconChanged )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_FaviconUri )(
            ICoreWebView2_28 * This,
             LPWSTR *value);
        HRESULT ( STDMETHODCALLTYPE *GetFavicon )(
            ICoreWebView2_28 * This,
             COREWEBVIEW2_FAVICON_IMAGE_FORMAT format,
             ICoreWebView2GetFaviconCompletedHandler *completedHandler);
        HRESULT ( STDMETHODCALLTYPE *Print )(
            ICoreWebView2_28 * This,
             ICoreWebView2PrintSettings *printSettings,
             ICoreWebView2PrintCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *ShowPrintUI )(
            ICoreWebView2_28 * This,
             COREWEBVIEW2_PRINT_DIALOG_KIND printDialogKind);
        HRESULT ( STDMETHODCALLTYPE *PrintToPdfStream )(
            ICoreWebView2_28 * This,
             ICoreWebView2PrintSettings *printSettings,
             ICoreWebView2PrintToPdfStreamCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *PostSharedBufferToScript )(
            ICoreWebView2_28 * This,
             ICoreWebView2SharedBuffer *sharedBuffer,
             COREWEBVIEW2_SHARED_BUFFER_ACCESS access,
             LPCWSTR additionalDataAsJson);
        HRESULT ( STDMETHODCALLTYPE *add_LaunchingExternalUriScheme )(
            ICoreWebView2_28 * This,
             ICoreWebView2LaunchingExternalUriSchemeEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_LaunchingExternalUriScheme )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_MemoryUsageTargetLevel )(
            ICoreWebView2_28 * This,
             COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL *value);
         HRESULT ( STDMETHODCALLTYPE *put_MemoryUsageTargetLevel )(
            ICoreWebView2_28 * This,
             COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL value);
         HRESULT ( STDMETHODCALLTYPE *get_FrameId )(
            ICoreWebView2_28 * This,
             UINT32 *value);
        HRESULT ( STDMETHODCALLTYPE *ExecuteScriptWithResult )(
            ICoreWebView2_28 * This,
             LPCWSTR javaScript,
             ICoreWebView2ExecuteScriptWithResultCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *AddWebResourceRequestedFilterWithRequestSourceKinds )(
            ICoreWebView2_28 * This,
             LPCWSTR uri,
             COREWEBVIEW2_WEB_RESOURCE_CONTEXT ResourceContext,
             COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS requestSourceKinds);
        HRESULT ( STDMETHODCALLTYPE *RemoveWebResourceRequestedFilterWithRequestSourceKinds )(
            ICoreWebView2_28 * This,
             LPCWSTR uri,
             COREWEBVIEW2_WEB_RESOURCE_CONTEXT ResourceContext,
             COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS requestSourceKinds);
        HRESULT ( STDMETHODCALLTYPE *PostWebMessageAsJsonWithAdditionalObjects )(
            ICoreWebView2_28 * This,
             LPCWSTR webMessageAsJson,
             ICoreWebView2ObjectCollectionView *additionalObjects);
        HRESULT ( STDMETHODCALLTYPE *add_NotificationReceived )(
            ICoreWebView2_28 * This,
             ICoreWebView2NotificationReceivedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NotificationReceived )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_SaveAsUIShowing )(
            ICoreWebView2_28 * This,
             ICoreWebView2SaveAsUIShowingEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_SaveAsUIShowing )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *ShowSaveAsUI )(
            ICoreWebView2_28 * This,
             ICoreWebView2ShowSaveAsUICompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *add_SaveFileSecurityCheckStarting )(
            ICoreWebView2_28 * This,
             ICoreWebView2SaveFileSecurityCheckStartingEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_SaveFileSecurityCheckStarting )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_ScreenCaptureStarting )(
            ICoreWebView2_28 * This,
             ICoreWebView2ScreenCaptureStartingEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ScreenCaptureStarting )(
            ICoreWebView2_28 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_Find )(
            ICoreWebView2_28 * This,
             ICoreWebView2Find **value);
        END_INTERFACE
    } ICoreWebView2_28Vtbl;
    interface ICoreWebView2_28
    {
        CONST_VTBL struct ICoreWebView2_28Vtbl *lpVtbl;
    };
#define ICoreWebView2_28_get_Settings(This,settings)	\
    ( (This)->lpVtbl -> get_Settings(This,settings) )
#define ICoreWebView2_28_Navigate(This,uri)	\
    ( (This)->lpVtbl -> Navigate(This,uri) )
#define ICoreWebView2_28_add_NavigationStarting(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_NavigationStarting(This,eventHandler,token) )
#define ICoreWebView2_28_add_ContentLoading(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_ContentLoading(This,eventHandler,token) )
#define ICoreWebView2_28_add_NavigationCompleted(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_NavigationCompleted(This,eventHandler,token) )
#define ICoreWebView2_28_add_FrameNavigationStarting(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_FrameNavigationStarting(This,eventHandler,token) )
#define ICoreWebView2_28_add_ScriptDialogOpening(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_ScriptDialogOpening(This,eventHandler,token) )
#define ICoreWebView2_28_add_PermissionRequested(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_PermissionRequested(This,eventHandler,token) )
#define ICoreWebView2_28_add_ProcessFailed(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_ProcessFailed(This,eventHandler,token) )
#define ICoreWebView2_28_AddScriptToExecuteOnDocumentCreated(This,javaScript,handler)	\
    ( (This)->lpVtbl -> AddScriptToExecuteOnDocumentCreated(This,javaScript,handler) )
#define ICoreWebView2_28_CallDevToolsProtocolMethod(This,methodName,parametersAsJson,handler)	\
    ( (This)->lpVtbl -> CallDevToolsProtocolMethod(This,methodName,parametersAsJson,handler) )
#define ICoreWebView2_28_Stop(This)	\
    ( (This)->lpVtbl -> Stop(This) )
#define ICoreWebView2_28_add_NewWindowRequested(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_NewWindowRequested(This,eventHandler,token) )
#define ICoreWebView2_28_add_WebResourceRequested(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_WebResourceRequested(This,eventHandler,token) )
#define ICoreWebView2_28_add_DownloadStarting(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_DownloadStarting(This,eventHandler,token) )
#define ICoreWebView2_28_add_ClientCertificateRequested(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_ClientCertificateRequested(This,eventHandler,token) )
#define ICoreWebView2_28_add_BasicAuthenticationRequested(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_BasicAuthenticationRequested(This,eventHandler,token) )
#define ICoreWebView2_28_add_LaunchingExternalUriScheme(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_LaunchingExternalUriScheme(This,eventHandler,token) )
#define ICoreWebView2_28_AddWebResourceRequestedFilterWithRequestSourceKinds(This,uri,ResourceContext,requestSourceKinds)	\
    ( (This)->lpVtbl -> AddWebResourceRequestedFilterWithRequestSourceKinds(This,uri,ResourceContext,requestSourceKinds) )
#define ICoreWebView2_28_add_SaveAsUIShowing(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_SaveAsUIShowing(This,eventHandler,token) )
#define ICoreWebView2_28_add_ScreenCaptureStarting(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_ScreenCaptureStarting(This,eventHandler,token) )
#define ICoreWebView2_28_get_Find(This,value)	\
    ( (This)->lpVtbl -> get_Find(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2AcceleratorKeyPressedEventArgs = {0x9f760f8a,0xfb79,0x42be,{0x99,0x90,0x7b,0x56,0x90,0x0f,0xa9,0xc7}};
    typedef struct ICoreWebView2AcceleratorKeyPressedEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2AcceleratorKeyPressedEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2AcceleratorKeyPressedEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2AcceleratorKeyPressedEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_KeyEventKind )(
            ICoreWebView2AcceleratorKeyPressedEventArgs * This,
             COREWEBVIEW2_KEY_EVENT_KIND *keyEventKind);
         HRESULT ( STDMETHODCALLTYPE *get_VirtualKey )(
            ICoreWebView2AcceleratorKeyPressedEventArgs * This,
             UINT *virtualKey);
         HRESULT ( STDMETHODCALLTYPE *get_KeyEventLParam )(
            ICoreWebView2AcceleratorKeyPressedEventArgs * This,
             INT *lParam);
         HRESULT ( STDMETHODCALLTYPE *get_PhysicalKeyStatus )(
            ICoreWebView2AcceleratorKeyPressedEventArgs * This,
             COREWEBVIEW2_PHYSICAL_KEY_STATUS *physicalKeyStatus);
         HRESULT ( STDMETHODCALLTYPE *get_Handled )(
            ICoreWebView2AcceleratorKeyPressedEventArgs * This,
             BOOL *handled);
         HRESULT ( STDMETHODCALLTYPE *put_Handled )(
            ICoreWebView2AcceleratorKeyPressedEventArgs * This,
             BOOL handled);
        END_INTERFACE
    } ICoreWebView2AcceleratorKeyPressedEventArgsVtbl;
    interface ICoreWebView2AcceleratorKeyPressedEventArgs
    {
        CONST_VTBL struct ICoreWebView2AcceleratorKeyPressedEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2AcceleratorKeyPressedEventArgs_get_KeyEventKind(This,keyEventKind)	\
    ( (This)->lpVtbl -> get_KeyEventKind(This,keyEventKind) )
#define ICoreWebView2AcceleratorKeyPressedEventArgs_get_VirtualKey(This,virtualKey)	\
    ( (This)->lpVtbl -> get_VirtualKey(This,virtualKey) )
#define ICoreWebView2AcceleratorKeyPressedEventArgs_get_PhysicalKeyStatus(This,physicalKeyStatus)	\
    ( (This)->lpVtbl -> get_PhysicalKeyStatus(This,physicalKeyStatus) )
#define ICoreWebView2AcceleratorKeyPressedEventArgs_put_Handled(This,handled)	\
    ( (This)->lpVtbl -> put_Handled(This,handled) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2BasicAuthenticationRequestedEventArgs = {0xef05516f,0xd897,0x4f9e,{0xb6,0x72,0xd8,0xe2,0x30,0x7a,0x3f,0xb0}};
    typedef struct ICoreWebView2BasicAuthenticationRequestedEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2BasicAuthenticationRequestedEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2BasicAuthenticationRequestedEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2BasicAuthenticationRequestedEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_Uri )(
            ICoreWebView2BasicAuthenticationRequestedEventArgs * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *get_Challenge )(
            ICoreWebView2BasicAuthenticationRequestedEventArgs * This,
             LPWSTR *challenge);
         HRESULT ( STDMETHODCALLTYPE *get_Response )(
            ICoreWebView2BasicAuthenticationRequestedEventArgs * This,
             ICoreWebView2BasicAuthenticationResponse **response);
         HRESULT ( STDMETHODCALLTYPE *get_Cancel )(
            ICoreWebView2BasicAuthenticationRequestedEventArgs * This,
             BOOL *cancel);
         HRESULT ( STDMETHODCALLTYPE *put_Cancel )(
            ICoreWebView2BasicAuthenticationRequestedEventArgs * This,
             BOOL cancel);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2BasicAuthenticationRequestedEventArgs * This,
             ICoreWebView2Deferral **deferral);
        END_INTERFACE
    } ICoreWebView2BasicAuthenticationRequestedEventArgsVtbl;
    interface ICoreWebView2BasicAuthenticationRequestedEventArgs
    {
        CONST_VTBL struct ICoreWebView2BasicAuthenticationRequestedEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2BasicAuthenticationRequestedEventArgs_put_Cancel(This,cancel)	\
    ( (This)->lpVtbl -> put_Cancel(This,cancel) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ClientCertificateRequestedEventArgs = {0xbc59db28,0xbcc3,0x11eb,{0x85,0x29,0x02,0x42,0xac,0x13,0x00,0x03}};
    typedef struct ICoreWebView2ClientCertificateRequestedEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_Host )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *get_Port )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             int *value);
         HRESULT ( STDMETHODCALLTYPE *get_IsProxy )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *get_AllowedCertificateAuthorities )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             ICoreWebView2StringCollection **value);
         HRESULT ( STDMETHODCALLTYPE *get_MutuallyTrustedCertificates )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             ICoreWebView2ClientCertificateCollection **value);
         HRESULT ( STDMETHODCALLTYPE *get_SelectedCertificate )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             ICoreWebView2ClientCertificate **value);
         HRESULT ( STDMETHODCALLTYPE *put_SelectedCertificate )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             ICoreWebView2ClientCertificate *value);
         HRESULT ( STDMETHODCALLTYPE *get_Cancel )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_Cancel )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_Handled )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_Handled )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             BOOL value);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2ClientCertificateRequestedEventArgs * This,
             ICoreWebView2Deferral **deferral);
        END_INTERFACE
    } ICoreWebView2ClientCertificateRequestedEventArgsVtbl;
    interface ICoreWebView2ClientCertificateRequestedEventArgs
    {
        CONST_VTBL struct ICoreWebView2ClientCertificateRequestedEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2ClientCertificateRequestedEventArgs_put_Cancel(This,value)	\
    ( (This)->lpVtbl -> put_Cancel(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2Controller = {0x4d00c0d1,0x9434,0x4eb6,{0x80,0x78,0x86,0x97,0xa5,0x60,0x33,0x4f}};
    typedef struct ICoreWebView2ControllerVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2Controller * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2Controller * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2Controller * This);
         HRESULT ( STDMETHODCALLTYPE *get_IsVisible )(
            ICoreWebView2Controller * This,
             BOOL *isVisible);
         HRESULT ( STDMETHODCALLTYPE *put_IsVisible )(
            ICoreWebView2Controller * This,
             BOOL isVisible);
         HRESULT ( STDMETHODCALLTYPE *get_Bounds )(
            ICoreWebView2Controller * This,
             RECT *bounds);
         HRESULT ( STDMETHODCALLTYPE *put_Bounds )(
            ICoreWebView2Controller * This,
             RECT bounds);
         HRESULT ( STDMETHODCALLTYPE *get_ZoomFactor )(
            ICoreWebView2Controller * This,
             double *zoomFactor);
         HRESULT ( STDMETHODCALLTYPE *put_ZoomFactor )(
            ICoreWebView2Controller * This,
             double zoomFactor);
        HRESULT ( STDMETHODCALLTYPE *add_ZoomFactorChanged )(
            ICoreWebView2Controller * This,
             ICoreWebView2ZoomFactorChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ZoomFactorChanged )(
            ICoreWebView2Controller * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *SetBoundsAndZoomFactor )(
            ICoreWebView2Controller * This,
             RECT bounds,
             double zoomFactor);
        HRESULT ( STDMETHODCALLTYPE *MoveFocus )(
            ICoreWebView2Controller * This,
             COREWEBVIEW2_MOVE_FOCUS_REASON reason);
        HRESULT ( STDMETHODCALLTYPE *add_MoveFocusRequested )(
            ICoreWebView2Controller * This,
             ICoreWebView2MoveFocusRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_MoveFocusRequested )(
            ICoreWebView2Controller * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_GotFocus )(
            ICoreWebView2Controller * This,
             ICoreWebView2FocusChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_GotFocus )(
            ICoreWebView2Controller * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_LostFocus )(
            ICoreWebView2Controller * This,
             ICoreWebView2FocusChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_LostFocus )(
            ICoreWebView2Controller * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_AcceleratorKeyPressed )(
            ICoreWebView2Controller * This,
             ICoreWebView2AcceleratorKeyPressedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_AcceleratorKeyPressed )(
            ICoreWebView2Controller * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_ParentWindow )(
            ICoreWebView2Controller * This,
             HWND *parentWindow);
         HRESULT ( STDMETHODCALLTYPE *put_ParentWindow )(
            ICoreWebView2Controller * This,
             HWND parentWindow);
        HRESULT ( STDMETHODCALLTYPE *NotifyParentWindowPositionChanged )(
            ICoreWebView2Controller * This);
        HRESULT ( STDMETHODCALLTYPE *Close )(
            ICoreWebView2Controller * This);
         HRESULT ( STDMETHODCALLTYPE *get_CoreWebView2 )(
            ICoreWebView2Controller * This,
             ICoreWebView2 **coreWebView2);
        END_INTERFACE
    } ICoreWebView2ControllerVtbl;
    interface ICoreWebView2Controller
    {
        CONST_VTBL struct ICoreWebView2ControllerVtbl *lpVtbl;
    };
#define ICoreWebView2Controller_AddRef(This)	\
    ( (This)->lpVtbl -> AddRef(This) )
#define ICoreWebView2Controller_put_IsVisible(This,isVisible)	\
    ( (This)->lpVtbl -> put_IsVisible(This,isVisible) )
#define ICoreWebView2Controller_put_Bounds(This,bounds)	\
    ( (This)->lpVtbl -> put_Bounds(This,bounds) )
#define ICoreWebView2Controller_get_ZoomFactor(This,zoomFactor)	\
    ( (This)->lpVtbl -> get_ZoomFactor(This,zoomFactor) )
#define ICoreWebView2Controller_put_ZoomFactor(This,zoomFactor)	\
    ( (This)->lpVtbl -> put_ZoomFactor(This,zoomFactor) )
#define ICoreWebView2Controller_add_ZoomFactorChanged(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_ZoomFactorChanged(This,eventHandler,token) )
#define ICoreWebView2Controller_add_MoveFocusRequested(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_MoveFocusRequested(This,eventHandler,token) )
#define ICoreWebView2Controller_add_GotFocus(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_GotFocus(This,eventHandler,token) )
#define ICoreWebView2Controller_add_LostFocus(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_LostFocus(This,eventHandler,token) )
#define ICoreWebView2Controller_add_AcceleratorKeyPressed(This,eventHandler,token)	\
    ( (This)->lpVtbl -> add_AcceleratorKeyPressed(This,eventHandler,token) )
#define ICoreWebView2Controller_NotifyParentWindowPositionChanged(This)	\
    ( (This)->lpVtbl -> NotifyParentWindowPositionChanged(This) )
#define ICoreWebView2Controller_Close(This)	\
    ( (This)->lpVtbl -> Close(This) )
#define ICoreWebView2Controller_get_CoreWebView2(This,coreWebView2)	\
    ( (This)->lpVtbl -> get_CoreWebView2(This,coreWebView2) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2AcceleratorKeyPressedEventHandler = {0xb29c7e28,0xfa79,0x41a8,{0x8e,0x44,0x65,0x81,0x1c,0x76,0xdc,0xb2}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2FocusChangedEventHandler = {0x05ea24bd,0x6452,0x4926,{0x90,0x14,0x4b,0x82,0xb4,0x98,0x13,0x5d}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2MoveFocusRequestedEventHandler = {0x69035451,0x6dc7,0x4cb8,{0x9b,0xce,0xb2,0xbd,0x70,0xad,0x28,0x9f}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ZoomFactorChangedEventHandler = {0xb52d71d6,0xc4df,0x4543,{0xa9,0x0c,0x64,0xa3,0xe6,0x0f,0x38,0xcb}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2Controller4 = {0x97d418d5,0xa426,0x4e49,{0xa1,0x51,0xe1,0xa1,0x0f,0x32,0x7d,0x9e}};
    typedef struct ICoreWebView2Controller4Vtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2Controller4 * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2Controller4 * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2Controller4 * This);
         HRESULT ( STDMETHODCALLTYPE *get_IsVisible )(
            ICoreWebView2Controller4 * This,
             BOOL *isVisible);
         HRESULT ( STDMETHODCALLTYPE *put_IsVisible )(
            ICoreWebView2Controller4 * This,
             BOOL isVisible);
         HRESULT ( STDMETHODCALLTYPE *get_Bounds )(
            ICoreWebView2Controller4 * This,
             RECT *bounds);
         HRESULT ( STDMETHODCALLTYPE *put_Bounds )(
            ICoreWebView2Controller4 * This,
             RECT bounds);
         HRESULT ( STDMETHODCALLTYPE *get_ZoomFactor )(
            ICoreWebView2Controller4 * This,
             double *zoomFactor);
         HRESULT ( STDMETHODCALLTYPE *put_ZoomFactor )(
            ICoreWebView2Controller4 * This,
             double zoomFactor);
        HRESULT ( STDMETHODCALLTYPE *add_ZoomFactorChanged )(
            ICoreWebView2Controller4 * This,
             ICoreWebView2ZoomFactorChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ZoomFactorChanged )(
            ICoreWebView2Controller4 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *SetBoundsAndZoomFactor )(
            ICoreWebView2Controller4 * This,
             RECT bounds,
             double zoomFactor);
        HRESULT ( STDMETHODCALLTYPE *MoveFocus )(
            ICoreWebView2Controller4 * This,
             COREWEBVIEW2_MOVE_FOCUS_REASON reason);
        HRESULT ( STDMETHODCALLTYPE *add_MoveFocusRequested )(
            ICoreWebView2Controller4 * This,
             ICoreWebView2MoveFocusRequestedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_MoveFocusRequested )(
            ICoreWebView2Controller4 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_GotFocus )(
            ICoreWebView2Controller4 * This,
             ICoreWebView2FocusChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_GotFocus )(
            ICoreWebView2Controller4 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_LostFocus )(
            ICoreWebView2Controller4 * This,
             ICoreWebView2FocusChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_LostFocus )(
            ICoreWebView2Controller4 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_AcceleratorKeyPressed )(
            ICoreWebView2Controller4 * This,
             ICoreWebView2AcceleratorKeyPressedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_AcceleratorKeyPressed )(
            ICoreWebView2Controller4 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_ParentWindow )(
            ICoreWebView2Controller4 * This,
             HWND *parentWindow);
         HRESULT ( STDMETHODCALLTYPE *put_ParentWindow )(
            ICoreWebView2Controller4 * This,
             HWND parentWindow);
        HRESULT ( STDMETHODCALLTYPE *NotifyParentWindowPositionChanged )(
            ICoreWebView2Controller4 * This);
        HRESULT ( STDMETHODCALLTYPE *Close )(
            ICoreWebView2Controller4 * This);
         HRESULT ( STDMETHODCALLTYPE *get_CoreWebView2 )(
            ICoreWebView2Controller4 * This,
             ICoreWebView2 **coreWebView2);
         HRESULT ( STDMETHODCALLTYPE *get_DefaultBackgroundColor )(
            ICoreWebView2Controller4 * This,
             COREWEBVIEW2_COLOR *value);
         HRESULT ( STDMETHODCALLTYPE *put_DefaultBackgroundColor )(
            ICoreWebView2Controller4 * This,
             COREWEBVIEW2_COLOR value);
         HRESULT ( STDMETHODCALLTYPE *get_RasterizationScale )(
            ICoreWebView2Controller4 * This,
             double *scale);
         HRESULT ( STDMETHODCALLTYPE *put_RasterizationScale )(
            ICoreWebView2Controller4 * This,
             double scale);
         HRESULT ( STDMETHODCALLTYPE *get_ShouldDetectMonitorScaleChanges )(
            ICoreWebView2Controller4 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_ShouldDetectMonitorScaleChanges )(
            ICoreWebView2Controller4 * This,
             BOOL value);
        HRESULT ( STDMETHODCALLTYPE *add_RasterizationScaleChanged )(
            ICoreWebView2Controller4 * This,
             ICoreWebView2RasterizationScaleChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_RasterizationScaleChanged )(
            ICoreWebView2Controller4 * This,
             EventRegistrationToken token);
         HRESULT ( STDMETHODCALLTYPE *get_BoundsMode )(
            ICoreWebView2Controller4 * This,
             COREWEBVIEW2_BOUNDS_MODE *boundsMode);
         HRESULT ( STDMETHODCALLTYPE *put_BoundsMode )(
            ICoreWebView2Controller4 * This,
             COREWEBVIEW2_BOUNDS_MODE boundsMode);
         HRESULT ( STDMETHODCALLTYPE *get_AllowExternalDrop )(
            ICoreWebView2Controller4 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_AllowExternalDrop )(
            ICoreWebView2Controller4 * This,
             BOOL value);
        END_INTERFACE
    } ICoreWebView2Controller4Vtbl;
    interface ICoreWebView2Controller4
    {
        CONST_VTBL struct ICoreWebView2Controller4Vtbl *lpVtbl;
    };
#define ICoreWebView2Controller4_put_AllowExternalDrop(This,value)	\
    ( (This)->lpVtbl -> put_AllowExternalDrop(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ControllerOptions = {0x12aae616,0x8ccb,0x44ec,{0xbc,0xb3,0xeb,0x18,0x31,0x88,0x16,0x35}};
    typedef struct ICoreWebView2ControllerOptionsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2ControllerOptions * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2ControllerOptions * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2ControllerOptions * This);
         HRESULT ( STDMETHODCALLTYPE *get_ProfileName )(
            ICoreWebView2ControllerOptions * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *put_ProfileName )(
            ICoreWebView2ControllerOptions * This,
             LPCWSTR value);
         HRESULT ( STDMETHODCALLTYPE *get_IsInPrivateModeEnabled )(
            ICoreWebView2ControllerOptions * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_IsInPrivateModeEnabled )(
            ICoreWebView2ControllerOptions * This,
             BOOL value);
        END_INTERFACE
    } ICoreWebView2ControllerOptionsVtbl;
    interface ICoreWebView2ControllerOptions
    {
        CONST_VTBL struct ICoreWebView2ControllerOptionsVtbl *lpVtbl;
    };
#define ICoreWebView2ControllerOptions_put_IsInPrivateModeEnabled(This,value)	\
    ( (This)->lpVtbl -> put_IsInPrivateModeEnabled(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2CustomSchemeRegistration = {0xd60ac92c,0x37a6,0x4b26,{0xa3,0x9e,0x95,0xcf,0xe5,0x90,0x47,0xbb}};
    typedef struct ICoreWebView2CustomSchemeRegistrationVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2CustomSchemeRegistration * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2CustomSchemeRegistration * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2CustomSchemeRegistration * This);
         HRESULT ( STDMETHODCALLTYPE *get_SchemeName )(
            ICoreWebView2CustomSchemeRegistration * This,
             LPWSTR *schemeName);
         HRESULT ( STDMETHODCALLTYPE *get_TreatAsSecure )(
            ICoreWebView2CustomSchemeRegistration * This,
             BOOL *treatAsSecure);
         HRESULT ( STDMETHODCALLTYPE *put_TreatAsSecure )(
            ICoreWebView2CustomSchemeRegistration * This,
             BOOL value);
        HRESULT ( STDMETHODCALLTYPE *GetAllowedOrigins )(
            ICoreWebView2CustomSchemeRegistration * This,
             UINT32 *allowedOriginsCount,
             LPWSTR **allowedOrigins);
        HRESULT ( STDMETHODCALLTYPE *SetAllowedOrigins )(
            ICoreWebView2CustomSchemeRegistration * This,
             UINT32 allowedOriginsCount,
             LPCWSTR *allowedOrigins);
         HRESULT ( STDMETHODCALLTYPE *get_HasAuthorityComponent )(
            ICoreWebView2CustomSchemeRegistration * This,
             BOOL *hasAuthorityComponent);
         HRESULT ( STDMETHODCALLTYPE *put_HasAuthorityComponent )(
            ICoreWebView2CustomSchemeRegistration * This,
             BOOL hasAuthorityComponent);
        END_INTERFACE
    } ICoreWebView2CustomSchemeRegistrationVtbl;
    interface ICoreWebView2CustomSchemeRegistration
    {
        CONST_VTBL struct ICoreWebView2CustomSchemeRegistrationVtbl *lpVtbl;
    };

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2Deferral = {0xc10e7f7b,0xb585,0x46f0,{0xa6,0x23,0x8b,0xef,0xbf,0x3e,0x4e,0xe0}};
    typedef struct ICoreWebView2DeferralVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2Deferral * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2Deferral * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2Deferral * This);
        HRESULT ( STDMETHODCALLTYPE *Complete )(
            ICoreWebView2Deferral * This);
        END_INTERFACE
    } ICoreWebView2DeferralVtbl;
    interface ICoreWebView2Deferral
    {
        CONST_VTBL struct ICoreWebView2DeferralVtbl *lpVtbl;
    };
#define ICoreWebView2Deferral_Complete(This)	\
    ( (This)->lpVtbl -> Complete(This) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2DownloadStartingEventArgs = {0xe99bbe21,0x43e9,0x4544,{0xa7,0x32,0x28,0x27,0x64,0xea,0xfa,0x60}};
    typedef struct ICoreWebView2DownloadStartingEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2DownloadStartingEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2DownloadStartingEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2DownloadStartingEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_DownloadOperation )(
            ICoreWebView2DownloadStartingEventArgs * This,
             ICoreWebView2DownloadOperation **downloadOperation);
         HRESULT ( STDMETHODCALLTYPE *get_Cancel )(
            ICoreWebView2DownloadStartingEventArgs * This,
             BOOL *cancel);
         HRESULT ( STDMETHODCALLTYPE *put_Cancel )(
            ICoreWebView2DownloadStartingEventArgs * This,
             BOOL cancel);
         HRESULT ( STDMETHODCALLTYPE *get_ResultFilePath )(
            ICoreWebView2DownloadStartingEventArgs * This,
             LPWSTR *resultFilePath);
         HRESULT ( STDMETHODCALLTYPE *put_ResultFilePath )(
            ICoreWebView2DownloadStartingEventArgs * This,
             LPCWSTR resultFilePath);
         HRESULT ( STDMETHODCALLTYPE *get_Handled )(
            ICoreWebView2DownloadStartingEventArgs * This,
             BOOL *handled);
         HRESULT ( STDMETHODCALLTYPE *put_Handled )(
            ICoreWebView2DownloadStartingEventArgs * This,
             BOOL handled);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2DownloadStartingEventArgs * This,
             ICoreWebView2Deferral **deferral);
        END_INTERFACE
    } ICoreWebView2DownloadStartingEventArgsVtbl;
    interface ICoreWebView2DownloadStartingEventArgs
    {
        CONST_VTBL struct ICoreWebView2DownloadStartingEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2DownloadStartingEventArgs_put_Cancel(This,cancel)	\
    ( (This)->lpVtbl -> put_Cancel(This,cancel) )
#define ICoreWebView2DownloadStartingEventArgs_put_Handled(This,handled)	\
    ( (This)->lpVtbl -> put_Handled(This,handled) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler = {0x4e8a3389,0xc9d8,0x4bd2,{0xb6,0xb5,0x12,0x4f,0xee,0x6c,0xc1,0x4d}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2Environment = {0xb96d755e,0x0319,0x4e92,{0xa2,0x96,0x23,0x43,0x6f,0x46,0xa1,0xfc}};
    typedef struct ICoreWebView2EnvironmentVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2Environment * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2Environment * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2Environment * This);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2Controller )(
            ICoreWebView2Environment * This,
            HWND parentWindow,
            ICoreWebView2CreateCoreWebView2ControllerCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CreateWebResourceResponse )(
            ICoreWebView2Environment * This,
             IStream *content,
             int statusCode,
             LPCWSTR reasonPhrase,
             LPCWSTR headers,
             ICoreWebView2WebResourceResponse **response);
         HRESULT ( STDMETHODCALLTYPE *get_BrowserVersionString )(
            ICoreWebView2Environment * This,
             LPWSTR *versionInfo);
        HRESULT ( STDMETHODCALLTYPE *add_NewBrowserVersionAvailable )(
            ICoreWebView2Environment * This,
             ICoreWebView2NewBrowserVersionAvailableEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NewBrowserVersionAvailable )(
            ICoreWebView2Environment * This,
             EventRegistrationToken token);
        END_INTERFACE
    } ICoreWebView2EnvironmentVtbl;
    interface ICoreWebView2Environment
    {
        CONST_VTBL struct ICoreWebView2EnvironmentVtbl *lpVtbl;
    };
#define ICoreWebView2Environment_AddRef(This)	\
    ( (This)->lpVtbl -> AddRef(This) )
#define ICoreWebView2Environment_CreateWebResourceResponse(This,content,statusCode,reasonPhrase,headers,response)	\
    ( (This)->lpVtbl -> CreateWebResourceResponse(This,content,statusCode,reasonPhrase,headers,response) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2CreateCoreWebView2ControllerCompletedHandler = {0x6c4819f3,0xc9b7,0x4260,{0x81,0x27,0xc9,0xf5,0xbd,0xe7,0xf6,0x8c}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2Environment8 = {0xd6eb91dd,0xc3d2,0x45e5,{0xbd,0x29,0x6d,0xc2,0xbc,0x4d,0xe9,0xcf}};
    typedef struct ICoreWebView2Environment8Vtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2Environment8 * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2Environment8 * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2Environment8 * This);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2Controller )(
            ICoreWebView2Environment8 * This,
            HWND parentWindow,
            ICoreWebView2CreateCoreWebView2ControllerCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CreateWebResourceResponse )(
            ICoreWebView2Environment8 * This,
             IStream *content,
             int statusCode,
             LPCWSTR reasonPhrase,
             LPCWSTR headers,
             ICoreWebView2WebResourceResponse **response);
         HRESULT ( STDMETHODCALLTYPE *get_BrowserVersionString )(
            ICoreWebView2Environment8 * This,
             LPWSTR *versionInfo);
        HRESULT ( STDMETHODCALLTYPE *add_NewBrowserVersionAvailable )(
            ICoreWebView2Environment8 * This,
             ICoreWebView2NewBrowserVersionAvailableEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NewBrowserVersionAvailable )(
            ICoreWebView2Environment8 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *CreateWebResourceRequest )(
            ICoreWebView2Environment8 * This,
             LPCWSTR uri,
             LPCWSTR Method,
             IStream *postData,
             LPCWSTR Headers,
             ICoreWebView2WebResourceRequest **value);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2CompositionController )(
            ICoreWebView2Environment8 * This,
             HWND ParentWindow,
             ICoreWebView2CreateCoreWebView2CompositionControllerCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2PointerInfo )(
            ICoreWebView2Environment8 * This,
             ICoreWebView2PointerInfo **value);
        HRESULT ( STDMETHODCALLTYPE *GetAutomationProviderForWindow )(
            ICoreWebView2Environment8 * This,
             HWND hwnd,
             IUnknown **value);
        HRESULT ( STDMETHODCALLTYPE *add_BrowserProcessExited )(
            ICoreWebView2Environment8 * This,
             ICoreWebView2BrowserProcessExitedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_BrowserProcessExited )(
            ICoreWebView2Environment8 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *CreatePrintSettings )(
            ICoreWebView2Environment8 * This,
             ICoreWebView2PrintSettings **value);
         HRESULT ( STDMETHODCALLTYPE *get_UserDataFolder )(
            ICoreWebView2Environment8 * This,
             LPWSTR *value);
        HRESULT ( STDMETHODCALLTYPE *add_ProcessInfosChanged )(
            ICoreWebView2Environment8 * This,
             ICoreWebView2ProcessInfosChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ProcessInfosChanged )(
            ICoreWebView2Environment8 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *GetProcessInfos )(
            ICoreWebView2Environment8 * This,
             ICoreWebView2ProcessInfoCollection **value);
        END_INTERFACE
    } ICoreWebView2Environment8Vtbl;
    interface ICoreWebView2Environment8
    {
        CONST_VTBL struct ICoreWebView2Environment8Vtbl *lpVtbl;
    };
#define ICoreWebView2Environment8_GetProcessInfos(This,value)	\
    ( (This)->lpVtbl -> GetProcessInfos(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ProcessInfoCollection = {0x402b99cd,0xa0cc,0x4fa5,{0xb7,0xa5,0x51,0xd8,0x6a,0x1d,0x23,0x39}};
    typedef struct ICoreWebView2ProcessInfoCollectionVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2ProcessInfoCollection * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2ProcessInfoCollection * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2ProcessInfoCollection * This);
         HRESULT ( STDMETHODCALLTYPE *get_Count )(
            ICoreWebView2ProcessInfoCollection * This,
             UINT32 *value);
        HRESULT ( STDMETHODCALLTYPE *GetValueAtIndex )(
            ICoreWebView2ProcessInfoCollection * This,
             UINT32 index,
             ICoreWebView2ProcessInfo **value);
        END_INTERFACE
    } ICoreWebView2ProcessInfoCollectionVtbl;
    interface ICoreWebView2ProcessInfoCollection
    {
        CONST_VTBL struct ICoreWebView2ProcessInfoCollectionVtbl *lpVtbl;
    };
#define ICoreWebView2ProcessInfoCollection_GetValueAtIndex(This,index,value)	\
    ( (This)->lpVtbl -> GetValueAtIndex(This,index,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2Environment10 = {0xee0eb9df,0x6f12,0x46ce,{0xb5,0x3f,0x3f,0x47,0xb9,0xc9,0x28,0xe0}};
    typedef struct ICoreWebView2Environment10Vtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2Environment10 * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2Environment10 * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2Environment10 * This);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2Controller )(
            ICoreWebView2Environment10 * This,
            HWND parentWindow,
            ICoreWebView2CreateCoreWebView2ControllerCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CreateWebResourceResponse )(
            ICoreWebView2Environment10 * This,
             IStream *content,
             int statusCode,
             LPCWSTR reasonPhrase,
             LPCWSTR headers,
             ICoreWebView2WebResourceResponse **response);
         HRESULT ( STDMETHODCALLTYPE *get_BrowserVersionString )(
            ICoreWebView2Environment10 * This,
             LPWSTR *versionInfo);
        HRESULT ( STDMETHODCALLTYPE *add_NewBrowserVersionAvailable )(
            ICoreWebView2Environment10 * This,
             ICoreWebView2NewBrowserVersionAvailableEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NewBrowserVersionAvailable )(
            ICoreWebView2Environment10 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *CreateWebResourceRequest )(
            ICoreWebView2Environment10 * This,
             LPCWSTR uri,
             LPCWSTR Method,
             IStream *postData,
             LPCWSTR Headers,
             ICoreWebView2WebResourceRequest **value);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2CompositionController )(
            ICoreWebView2Environment10 * This,
             HWND ParentWindow,
             ICoreWebView2CreateCoreWebView2CompositionControllerCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2PointerInfo )(
            ICoreWebView2Environment10 * This,
             ICoreWebView2PointerInfo **value);
        HRESULT ( STDMETHODCALLTYPE *GetAutomationProviderForWindow )(
            ICoreWebView2Environment10 * This,
             HWND hwnd,
             IUnknown **value);
        HRESULT ( STDMETHODCALLTYPE *add_BrowserProcessExited )(
            ICoreWebView2Environment10 * This,
             ICoreWebView2BrowserProcessExitedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_BrowserProcessExited )(
            ICoreWebView2Environment10 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *CreatePrintSettings )(
            ICoreWebView2Environment10 * This,
             ICoreWebView2PrintSettings **value);
         HRESULT ( STDMETHODCALLTYPE *get_UserDataFolder )(
            ICoreWebView2Environment10 * This,
             LPWSTR *value);
        HRESULT ( STDMETHODCALLTYPE *add_ProcessInfosChanged )(
            ICoreWebView2Environment10 * This,
             ICoreWebView2ProcessInfosChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ProcessInfosChanged )(
            ICoreWebView2Environment10 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *GetProcessInfos )(
            ICoreWebView2Environment10 * This,
             ICoreWebView2ProcessInfoCollection **value);
        HRESULT ( STDMETHODCALLTYPE *CreateContextMenuItem )(
            ICoreWebView2Environment10 * This,
             LPCWSTR Label,
             IStream *iconStream,
             COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND Kind,
             ICoreWebView2ContextMenuItem **value);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2ControllerOptions )(
            ICoreWebView2Environment10 * This,
             ICoreWebView2ControllerOptions **value);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2ControllerWithOptions )(
            ICoreWebView2Environment10 * This,
             HWND ParentWindow,
             ICoreWebView2ControllerOptions *options,
             ICoreWebView2CreateCoreWebView2ControllerCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2CompositionControllerWithOptions )(
            ICoreWebView2Environment10 * This,
             HWND ParentWindow,
             ICoreWebView2ControllerOptions *options,
             ICoreWebView2CreateCoreWebView2CompositionControllerCompletedHandler *handler);
        END_INTERFACE
    } ICoreWebView2Environment10Vtbl;
    interface ICoreWebView2Environment10
    {
        CONST_VTBL struct ICoreWebView2Environment10Vtbl *lpVtbl;
    };
#define ICoreWebView2Environment10_CreateCoreWebView2ControllerOptions(This,value)	\
    ( (This)->lpVtbl -> CreateCoreWebView2ControllerOptions(This,value) )
#define ICoreWebView2Environment10_CreateCoreWebView2ControllerWithOptions(This,ParentWindow,options,handler)	\
    ( (This)->lpVtbl -> CreateCoreWebView2ControllerWithOptions(This,ParentWindow,options,handler) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2Environment15 = {0x2ac5ebfb,0xe654,0x5961,{0xa6,0x67,0x79,0x71,0x88,0x5c,0x7b,0x27}};
    typedef struct ICoreWebView2Environment15Vtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2Environment15 * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2Environment15 * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2Environment15 * This);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2Controller )(
            ICoreWebView2Environment15 * This,
            HWND parentWindow,
            ICoreWebView2CreateCoreWebView2ControllerCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CreateWebResourceResponse )(
            ICoreWebView2Environment15 * This,
             IStream *content,
             int statusCode,
             LPCWSTR reasonPhrase,
             LPCWSTR headers,
             ICoreWebView2WebResourceResponse **response);
         HRESULT ( STDMETHODCALLTYPE *get_BrowserVersionString )(
            ICoreWebView2Environment15 * This,
             LPWSTR *versionInfo);
        HRESULT ( STDMETHODCALLTYPE *add_NewBrowserVersionAvailable )(
            ICoreWebView2Environment15 * This,
             ICoreWebView2NewBrowserVersionAvailableEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_NewBrowserVersionAvailable )(
            ICoreWebView2Environment15 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *CreateWebResourceRequest )(
            ICoreWebView2Environment15 * This,
             LPCWSTR uri,
             LPCWSTR Method,
             IStream *postData,
             LPCWSTR Headers,
             ICoreWebView2WebResourceRequest **value);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2CompositionController )(
            ICoreWebView2Environment15 * This,
             HWND ParentWindow,
             ICoreWebView2CreateCoreWebView2CompositionControllerCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2PointerInfo )(
            ICoreWebView2Environment15 * This,
             ICoreWebView2PointerInfo **value);
        HRESULT ( STDMETHODCALLTYPE *GetAutomationProviderForWindow )(
            ICoreWebView2Environment15 * This,
             HWND hwnd,
             IUnknown **value);
        HRESULT ( STDMETHODCALLTYPE *add_BrowserProcessExited )(
            ICoreWebView2Environment15 * This,
             ICoreWebView2BrowserProcessExitedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_BrowserProcessExited )(
            ICoreWebView2Environment15 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *CreatePrintSettings )(
            ICoreWebView2Environment15 * This,
             ICoreWebView2PrintSettings **value);
         HRESULT ( STDMETHODCALLTYPE *get_UserDataFolder )(
            ICoreWebView2Environment15 * This,
             LPWSTR *value);
        HRESULT ( STDMETHODCALLTYPE *add_ProcessInfosChanged )(
            ICoreWebView2Environment15 * This,
             ICoreWebView2ProcessInfosChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ProcessInfosChanged )(
            ICoreWebView2Environment15 * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *GetProcessInfos )(
            ICoreWebView2Environment15 * This,
             ICoreWebView2ProcessInfoCollection **value);
        HRESULT ( STDMETHODCALLTYPE *CreateContextMenuItem )(
            ICoreWebView2Environment15 * This,
             LPCWSTR Label,
             IStream *iconStream,
             COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND Kind,
             ICoreWebView2ContextMenuItem **value);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2ControllerOptions )(
            ICoreWebView2Environment15 * This,
             ICoreWebView2ControllerOptions **value);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2ControllerWithOptions )(
            ICoreWebView2Environment15 * This,
             HWND ParentWindow,
             ICoreWebView2ControllerOptions *options,
             ICoreWebView2CreateCoreWebView2ControllerCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CreateCoreWebView2CompositionControllerWithOptions )(
            ICoreWebView2Environment15 * This,
             HWND ParentWindow,
             ICoreWebView2ControllerOptions *options,
             ICoreWebView2CreateCoreWebView2CompositionControllerCompletedHandler *handler);
         HRESULT ( STDMETHODCALLTYPE *get_FailureReportFolderPath )(
            ICoreWebView2Environment15 * This,
             LPWSTR *value);
        HRESULT ( STDMETHODCALLTYPE *CreateSharedBuffer )(
            ICoreWebView2Environment15 * This,
             UINT64 Size,
             ICoreWebView2SharedBuffer **value);
        HRESULT ( STDMETHODCALLTYPE *GetProcessExtendedInfos )(
            ICoreWebView2Environment15 * This,
             ICoreWebView2GetProcessExtendedInfosCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *CreateWebFileSystemFileHandle )(
            ICoreWebView2Environment15 * This,
             LPCWSTR path,
             COREWEBVIEW2_FILE_SYSTEM_HANDLE_PERMISSION permission,
             ICoreWebView2FileSystemHandle **value);
        HRESULT ( STDMETHODCALLTYPE *CreateWebFileSystemDirectoryHandle )(
            ICoreWebView2Environment15 * This,
             LPCWSTR path,
             COREWEBVIEW2_FILE_SYSTEM_HANDLE_PERMISSION permission,
             ICoreWebView2FileSystemHandle **value);
        HRESULT ( STDMETHODCALLTYPE *CreateObjectCollection )(
            ICoreWebView2Environment15 * This,
             UINT32 length,
             IUnknown **items,
             ICoreWebView2ObjectCollection **objectCollection);
        HRESULT ( STDMETHODCALLTYPE *CreateFindOptions )(
            ICoreWebView2Environment15 * This,
             ICoreWebView2FindOptions **value);
        END_INTERFACE
    } ICoreWebView2Environment15Vtbl;
    interface ICoreWebView2Environment15
    {
        CONST_VTBL struct ICoreWebView2Environment15Vtbl *lpVtbl;
    };
#define ICoreWebView2Environment15_CreateFindOptions(This,value)	\
    ( (This)->lpVtbl -> CreateFindOptions(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2EnvironmentOptions = {0x2fde08a8,0x1e9a,0x4766,{0x8c,0x05,0x95,0xa9,0xce,0xb9,0xd1,0xc5}};
    typedef struct ICoreWebView2EnvironmentOptionsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2EnvironmentOptions * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2EnvironmentOptions * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2EnvironmentOptions * This);
         HRESULT ( STDMETHODCALLTYPE *get_AdditionalBrowserArguments )(
            ICoreWebView2EnvironmentOptions * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *put_AdditionalBrowserArguments )(
            ICoreWebView2EnvironmentOptions * This,
             LPCWSTR value);
         HRESULT ( STDMETHODCALLTYPE *get_Language )(
            ICoreWebView2EnvironmentOptions * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *put_Language )(
            ICoreWebView2EnvironmentOptions * This,
             LPCWSTR value);
         HRESULT ( STDMETHODCALLTYPE *get_TargetCompatibleBrowserVersion )(
            ICoreWebView2EnvironmentOptions * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *put_TargetCompatibleBrowserVersion )(
            ICoreWebView2EnvironmentOptions * This,
             LPCWSTR value);
         HRESULT ( STDMETHODCALLTYPE *get_AllowSingleSignOnUsingOSPrimaryAccount )(
            ICoreWebView2EnvironmentOptions * This,
             BOOL *allow);
         HRESULT ( STDMETHODCALLTYPE *put_AllowSingleSignOnUsingOSPrimaryAccount )(
            ICoreWebView2EnvironmentOptions * This,
             BOOL allow);
        END_INTERFACE
    } ICoreWebView2EnvironmentOptionsVtbl;
    interface ICoreWebView2EnvironmentOptions
    {
        CONST_VTBL struct ICoreWebView2EnvironmentOptionsVtbl *lpVtbl;
    };

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2EnvironmentOptions2 = {0xff85c98a,0x1ba7,0x4a6b,{0x90,0xc8,0x2b,0x75,0x2c,0x89,0xe9,0xe2}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2EnvironmentOptions3 = {0x4a5c436e,0xa9e3,0x4a2e,{0x89,0xc3,0x91,0x0d,0x35,0x13,0xf5,0xcc}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2EnvironmentOptions4 = {0xac52d13f,0x0d38,0x475a,{0x9d,0xca,0x87,0x65,0x80,0xd6,0x79,0x3e}};
    typedef struct ICoreWebView2EnvironmentOptions4Vtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2EnvironmentOptions4 * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2EnvironmentOptions4 * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2EnvironmentOptions4 * This);
        HRESULT ( STDMETHODCALLTYPE *GetCustomSchemeRegistrations )(
            ICoreWebView2EnvironmentOptions4 * This,
             UINT32 *count,
             ICoreWebView2CustomSchemeRegistration ***schemeRegistrations);
        HRESULT ( STDMETHODCALLTYPE *SetCustomSchemeRegistrations )(
            ICoreWebView2EnvironmentOptions4 * This,
             UINT32 count,
             ICoreWebView2CustomSchemeRegistration **schemeRegistrations);
        END_INTERFACE
    } ICoreWebView2EnvironmentOptions4Vtbl;
    interface ICoreWebView2EnvironmentOptions4
    {
        CONST_VTBL struct ICoreWebView2EnvironmentOptions4Vtbl *lpVtbl;
    };

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2EnvironmentOptions5 = {0x0ae35d64,0xc47f,0x4464,{0x81,0x4e,0x25,0x9c,0x34,0x5d,0x15,0x01}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2EnvironmentOptions6 = {0x57d29cc3,0xc84f,0x42a0,{0xb0,0xe2,0xef,0xfb,0xd5,0xe1,0x79,0xde}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2Find = {0xa3ec0f5f,0xddbc,0x54ed,{0x85,0x46,0xaf,0x75,0xa7,0x85,0xb9,0xa6}};
    typedef struct ICoreWebView2FindVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2Find * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2Find * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2Find * This);
         HRESULT ( STDMETHODCALLTYPE *get_ActiveMatchIndex )(
            ICoreWebView2Find * This,
             INT32 *value);
         HRESULT ( STDMETHODCALLTYPE *get_MatchCount )(
            ICoreWebView2Find * This,
             INT32 *value);
        HRESULT ( STDMETHODCALLTYPE *add_ActiveMatchIndexChanged )(
            ICoreWebView2Find * This,
             ICoreWebView2FindActiveMatchIndexChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_ActiveMatchIndexChanged )(
            ICoreWebView2Find * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *add_MatchCountChanged )(
            ICoreWebView2Find * This,
             ICoreWebView2FindMatchCountChangedEventHandler *eventHandler,
             EventRegistrationToken *token);
        HRESULT ( STDMETHODCALLTYPE *remove_MatchCountChanged )(
            ICoreWebView2Find * This,
             EventRegistrationToken token);
        HRESULT ( STDMETHODCALLTYPE *Start )(
            ICoreWebView2Find * This,
             ICoreWebView2FindOptions *options,
             ICoreWebView2FindStartCompletedHandler *handler);
        HRESULT ( STDMETHODCALLTYPE *FindNext )(
            ICoreWebView2Find * This);
        HRESULT ( STDMETHODCALLTYPE *FindPrevious )(
            ICoreWebView2Find * This);
        HRESULT ( STDMETHODCALLTYPE *Stop )(
            ICoreWebView2Find * This);
        END_INTERFACE
    } ICoreWebView2FindVtbl;
    interface ICoreWebView2Find
    {
        CONST_VTBL struct ICoreWebView2FindVtbl *lpVtbl;
    };
#define ICoreWebView2Find_get_ActiveMatchIndex(This,value)	\
    ( (This)->lpVtbl -> get_ActiveMatchIndex(This,value) )
#define ICoreWebView2Find_get_MatchCount(This,value)	\
    ( (This)->lpVtbl -> get_MatchCount(This,value) )
#define ICoreWebView2Find_Start(This,options,handler)	\
    ( (This)->lpVtbl -> Start(This,options,handler) )
#define ICoreWebView2Find_FindNext(This)	\
    ( (This)->lpVtbl -> FindNext(This) )
#define ICoreWebView2Find_FindPrevious(This)	\
    ( (This)->lpVtbl -> FindPrevious(This) )
#define ICoreWebView2Find_Stop(This)	\
    ( (This)->lpVtbl -> Stop(This) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2FindStartCompletedHandler = {0x6a90ecaf,0x44b0,0x5bd9,{0x8f,0x07,0x19,0x67,0xe1,0x7b,0xe9,0xfb}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2FindOptions = {0xe82e3b2b,0xa4af,0x5bc6,{0x94,0xc6,0x18,0xb4,0x41,0x57,0xa1,0x6c}};
    typedef struct ICoreWebView2FindOptionsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2FindOptions * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2FindOptions * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2FindOptions * This);
         HRESULT ( STDMETHODCALLTYPE *get_FindTerm )(
            ICoreWebView2FindOptions * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *put_FindTerm )(
            ICoreWebView2FindOptions * This,
             LPCWSTR value);
         HRESULT ( STDMETHODCALLTYPE *get_IsCaseSensitive )(
            ICoreWebView2FindOptions * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_IsCaseSensitive )(
            ICoreWebView2FindOptions * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_ShouldHighlightAllMatches )(
            ICoreWebView2FindOptions * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_ShouldHighlightAllMatches )(
            ICoreWebView2FindOptions * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_ShouldMatchWord )(
            ICoreWebView2FindOptions * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_ShouldMatchWord )(
            ICoreWebView2FindOptions * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_SuppressDefaultFindDialog )(
            ICoreWebView2FindOptions * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_SuppressDefaultFindDialog )(
            ICoreWebView2FindOptions * This,
             BOOL value);
        END_INTERFACE
    } ICoreWebView2FindOptionsVtbl;
    interface ICoreWebView2FindOptions
    {
        CONST_VTBL struct ICoreWebView2FindOptionsVtbl *lpVtbl;
    };
#define ICoreWebView2FindOptions_put_FindTerm(This,value)	\
    ( (This)->lpVtbl -> put_FindTerm(This,value) )
#define ICoreWebView2FindOptions_put_ShouldHighlightAllMatches(This,value)	\
    ( (This)->lpVtbl -> put_ShouldHighlightAllMatches(This,value) )
#define ICoreWebView2FindOptions_put_SuppressDefaultFindDialog(This,value)	\
    ( (This)->lpVtbl -> put_SuppressDefaultFindDialog(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2FrameNavigationStartingEventHandler = {0xe79908bf,0x2d5d,0x4968,{0x83,0xdb,0x26,0x3f,0xea,0x2c,0x1d,0xa3}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2LaunchingExternalUriSchemeEventArgs = {0x07D1A6C3,0x7175,0x4BA1,{0x93,0x06,0xE5,0x93,0xCA,0x07,0xE4,0x6C}};
    typedef struct ICoreWebView2LaunchingExternalUriSchemeEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2LaunchingExternalUriSchemeEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2LaunchingExternalUriSchemeEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2LaunchingExternalUriSchemeEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_Uri )(
            ICoreWebView2LaunchingExternalUriSchemeEventArgs * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *get_InitiatingOrigin )(
            ICoreWebView2LaunchingExternalUriSchemeEventArgs * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *get_IsUserInitiated )(
            ICoreWebView2LaunchingExternalUriSchemeEventArgs * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *get_Cancel )(
            ICoreWebView2LaunchingExternalUriSchemeEventArgs * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_Cancel )(
            ICoreWebView2LaunchingExternalUriSchemeEventArgs * This,
             BOOL value);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2LaunchingExternalUriSchemeEventArgs * This,
             ICoreWebView2Deferral **value);
        END_INTERFACE
    } ICoreWebView2LaunchingExternalUriSchemeEventArgsVtbl;
    interface ICoreWebView2LaunchingExternalUriSchemeEventArgs
    {
        CONST_VTBL struct ICoreWebView2LaunchingExternalUriSchemeEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2LaunchingExternalUriSchemeEventArgs_put_Cancel(This,value)	\
    ( (This)->lpVtbl -> put_Cancel(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2MoveFocusRequestedEventArgs = {0x2d6aa13b,0x3839,0x4a15,{0x92,0xfc,0xd8,0x8b,0x3c,0x0d,0x9c,0x9d}};
    typedef struct ICoreWebView2MoveFocusRequestedEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2MoveFocusRequestedEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2MoveFocusRequestedEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2MoveFocusRequestedEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_Reason )(
            ICoreWebView2MoveFocusRequestedEventArgs * This,
             COREWEBVIEW2_MOVE_FOCUS_REASON *reason);
         HRESULT ( STDMETHODCALLTYPE *get_Handled )(
            ICoreWebView2MoveFocusRequestedEventArgs * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_Handled )(
            ICoreWebView2MoveFocusRequestedEventArgs * This,
             BOOL value);
        END_INTERFACE
    } ICoreWebView2MoveFocusRequestedEventArgsVtbl;
    interface ICoreWebView2MoveFocusRequestedEventArgs
    {
        CONST_VTBL struct ICoreWebView2MoveFocusRequestedEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2MoveFocusRequestedEventArgs_put_Handled(This,value)	\
    ( (This)->lpVtbl -> put_Handled(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2NavigationCompletedEventArgs = {0x30d68b7d,0x20d9,0x4752,{0xa9,0xca,0xec,0x84,0x48,0xfb,0xb5,0xc1}};
    typedef struct ICoreWebView2NavigationCompletedEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2NavigationCompletedEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2NavigationCompletedEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2NavigationCompletedEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_IsSuccess )(
            ICoreWebView2NavigationCompletedEventArgs * This,
             BOOL *isSuccess);
         HRESULT ( STDMETHODCALLTYPE *get_WebErrorStatus )(
            ICoreWebView2NavigationCompletedEventArgs * This,
             COREWEBVIEW2_WEB_ERROR_STATUS *webErrorStatus);
         HRESULT ( STDMETHODCALLTYPE *get_NavigationId )(
            ICoreWebView2NavigationCompletedEventArgs * This,
             UINT64 *navigationId);
        END_INTERFACE
    } ICoreWebView2NavigationCompletedEventArgsVtbl;
    interface ICoreWebView2NavigationCompletedEventArgs
    {
        CONST_VTBL struct ICoreWebView2NavigationCompletedEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2NavigationCompletedEventArgs_get_IsSuccess(This,isSuccess)	\
    ( (This)->lpVtbl -> get_IsSuccess(This,isSuccess) )
#define ICoreWebView2NavigationCompletedEventArgs_get_WebErrorStatus(This,webErrorStatus)	\
    ( (This)->lpVtbl -> get_WebErrorStatus(This,webErrorStatus) )
#define ICoreWebView2NavigationCompletedEventArgs_get_NavigationId(This,navigationId)	\
    ( (This)->lpVtbl -> get_NavigationId(This,navigationId) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2NavigationStartingEventArgs = {0x5b495469,0xe119,0x438a,{0x9b,0x18,0x76,0x04,0xf2,0x5f,0x2e,0x49}};
    typedef struct ICoreWebView2NavigationStartingEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2NavigationStartingEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2NavigationStartingEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2NavigationStartingEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_Uri )(
            ICoreWebView2NavigationStartingEventArgs * This,
             LPWSTR *uri);
         HRESULT ( STDMETHODCALLTYPE *get_IsUserInitiated )(
            ICoreWebView2NavigationStartingEventArgs * This,
             BOOL *isUserInitiated);
         HRESULT ( STDMETHODCALLTYPE *get_IsRedirected )(
            ICoreWebView2NavigationStartingEventArgs * This,
             BOOL *isRedirected);
         HRESULT ( STDMETHODCALLTYPE *get_RequestHeaders )(
            ICoreWebView2NavigationStartingEventArgs * This,
             ICoreWebView2HttpRequestHeaders **requestHeaders);
         HRESULT ( STDMETHODCALLTYPE *get_Cancel )(
            ICoreWebView2NavigationStartingEventArgs * This,
             BOOL *cancel);
         HRESULT ( STDMETHODCALLTYPE *put_Cancel )(
            ICoreWebView2NavigationStartingEventArgs * This,
             BOOL cancel);
         HRESULT ( STDMETHODCALLTYPE *get_NavigationId )(
            ICoreWebView2NavigationStartingEventArgs * This,
             UINT64 *navigationId);
        END_INTERFACE
    } ICoreWebView2NavigationStartingEventArgsVtbl;
    interface ICoreWebView2NavigationStartingEventArgs
    {
        CONST_VTBL struct ICoreWebView2NavigationStartingEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2NavigationStartingEventArgs_get_Uri(This,uri)	\
    ( (This)->lpVtbl -> get_Uri(This,uri) )
#define ICoreWebView2NavigationStartingEventArgs_get_IsUserInitiated(This,isUserInitiated)	\
    ( (This)->lpVtbl -> get_IsUserInitiated(This,isUserInitiated) )
#define ICoreWebView2NavigationStartingEventArgs_put_Cancel(This,cancel)	\
    ( (This)->lpVtbl -> put_Cancel(This,cancel) )
#define ICoreWebView2NavigationStartingEventArgs_get_NavigationId(This,navigationId)	\
    ( (This)->lpVtbl -> get_NavigationId(This,navigationId) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2NewWindowRequestedEventArgs = {0x34acb11c,0xfc37,0x4418,{0x91,0x32,0xf9,0xc2,0x1d,0x1e,0xaf,0xb9}};
    typedef struct ICoreWebView2NewWindowRequestedEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2NewWindowRequestedEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2NewWindowRequestedEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2NewWindowRequestedEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_Uri )(
            ICoreWebView2NewWindowRequestedEventArgs * This,
             LPWSTR *uri);
         HRESULT ( STDMETHODCALLTYPE *put_NewWindow )(
            ICoreWebView2NewWindowRequestedEventArgs * This,
             ICoreWebView2 *newWindow);
         HRESULT ( STDMETHODCALLTYPE *get_NewWindow )(
            ICoreWebView2NewWindowRequestedEventArgs * This,
             ICoreWebView2 **newWindow);
         HRESULT ( STDMETHODCALLTYPE *put_Handled )(
            ICoreWebView2NewWindowRequestedEventArgs * This,
             BOOL handled);
         HRESULT ( STDMETHODCALLTYPE *get_Handled )(
            ICoreWebView2NewWindowRequestedEventArgs * This,
             BOOL *handled);
         HRESULT ( STDMETHODCALLTYPE *get_IsUserInitiated )(
            ICoreWebView2NewWindowRequestedEventArgs * This,
             BOOL *isUserInitiated);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2NewWindowRequestedEventArgs * This,
             ICoreWebView2Deferral **deferral);
         HRESULT ( STDMETHODCALLTYPE *get_WindowFeatures )(
            ICoreWebView2NewWindowRequestedEventArgs * This,
             ICoreWebView2WindowFeatures **value);
        END_INTERFACE
    } ICoreWebView2NewWindowRequestedEventArgsVtbl;
    interface ICoreWebView2NewWindowRequestedEventArgs
    {
        CONST_VTBL struct ICoreWebView2NewWindowRequestedEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2NewWindowRequestedEventArgs_get_Uri(This,uri)	\
    ( (This)->lpVtbl -> get_Uri(This,uri) )
#define ICoreWebView2NewWindowRequestedEventArgs_put_Handled(This,handled)	\
    ( (This)->lpVtbl -> put_Handled(This,handled) )
#define ICoreWebView2NewWindowRequestedEventArgs_get_IsUserInitiated(This,isUserInitiated)	\
    ( (This)->lpVtbl -> get_IsUserInitiated(This,isUserInitiated) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2PermissionRequestedEventArgs = {0x973ae2ef,0xff18,0x4894,{0x8f,0xb2,0x3c,0x75,0x8f,0x04,0x68,0x10}};
    typedef struct ICoreWebView2PermissionRequestedEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2PermissionRequestedEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2PermissionRequestedEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2PermissionRequestedEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_Uri )(
            ICoreWebView2PermissionRequestedEventArgs * This,
             LPWSTR *uri);
         HRESULT ( STDMETHODCALLTYPE *get_PermissionKind )(
            ICoreWebView2PermissionRequestedEventArgs * This,
             COREWEBVIEW2_PERMISSION_KIND *permissionKind);
         HRESULT ( STDMETHODCALLTYPE *get_IsUserInitiated )(
            ICoreWebView2PermissionRequestedEventArgs * This,
             BOOL *isUserInitiated);
         HRESULT ( STDMETHODCALLTYPE *get_State )(
            ICoreWebView2PermissionRequestedEventArgs * This,
             COREWEBVIEW2_PERMISSION_STATE *state);
         HRESULT ( STDMETHODCALLTYPE *put_State )(
            ICoreWebView2PermissionRequestedEventArgs * This,
             COREWEBVIEW2_PERMISSION_STATE state);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2PermissionRequestedEventArgs * This,
             ICoreWebView2Deferral **deferral);
        END_INTERFACE
    } ICoreWebView2PermissionRequestedEventArgsVtbl;
    interface ICoreWebView2PermissionRequestedEventArgs
    {
        CONST_VTBL struct ICoreWebView2PermissionRequestedEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2PermissionRequestedEventArgs_put_State(This,state)	\
    ( (This)->lpVtbl -> put_State(This,state) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2PermissionRequestedEventArgs3 = {0xe61670bc,0x3dce,0x4177,{0x86,0xd2,0xc6,0x29,0xae,0x3c,0xb6,0xac}};
    typedef struct ICoreWebView2PermissionRequestedEventArgs3Vtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2PermissionRequestedEventArgs3 * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2PermissionRequestedEventArgs3 * This);
         HRESULT ( STDMETHODCALLTYPE *get_Uri )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             LPWSTR *uri);
         HRESULT ( STDMETHODCALLTYPE *get_PermissionKind )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             COREWEBVIEW2_PERMISSION_KIND *permissionKind);
         HRESULT ( STDMETHODCALLTYPE *get_IsUserInitiated )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             BOOL *isUserInitiated);
         HRESULT ( STDMETHODCALLTYPE *get_State )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             COREWEBVIEW2_PERMISSION_STATE *state);
         HRESULT ( STDMETHODCALLTYPE *put_State )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             COREWEBVIEW2_PERMISSION_STATE state);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             ICoreWebView2Deferral **deferral);
         HRESULT ( STDMETHODCALLTYPE *get_Handled )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_Handled )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_SavesInProfile )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_SavesInProfile )(
            ICoreWebView2PermissionRequestedEventArgs3 * This,
             BOOL value);
        END_INTERFACE
    } ICoreWebView2PermissionRequestedEventArgs3Vtbl;
    interface ICoreWebView2PermissionRequestedEventArgs3
    {
        CONST_VTBL struct ICoreWebView2PermissionRequestedEventArgs3Vtbl *lpVtbl;
    };
#define ICoreWebView2PermissionRequestedEventArgs3_put_Handled(This,value)	\
    ( (This)->lpVtbl -> put_Handled(This,value) )
#define ICoreWebView2PermissionRequestedEventArgs3_put_SavesInProfile(This,value)	\
    ( (This)->lpVtbl -> put_SavesInProfile(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ProcessFailedEventArgs = {0x8155a9a4,0x1474,0x4a86,{0x8c,0xae,0x15,0x1b,0x0f,0xa6,0xb8,0xca}};
    typedef struct ICoreWebView2ProcessFailedEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2ProcessFailedEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2ProcessFailedEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2ProcessFailedEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_ProcessFailedKind )(
            ICoreWebView2ProcessFailedEventArgs * This,
             COREWEBVIEW2_PROCESS_FAILED_KIND *value);
        END_INTERFACE
    } ICoreWebView2ProcessFailedEventArgsVtbl;
    interface ICoreWebView2ProcessFailedEventArgs
    {
        CONST_VTBL struct ICoreWebView2ProcessFailedEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2ProcessFailedEventArgs_get_ProcessFailedKind(This,value)	\
    ( (This)->lpVtbl -> get_ProcessFailedKind(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ProcessInfo = {0x84FA7612,0x3F3D,0x4FBF,{0x88,0x9D,0xFA,0xD0,0x00,0x49,0x2D,0x72}};
    typedef struct ICoreWebView2ProcessInfoVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2ProcessInfo * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2ProcessInfo * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2ProcessInfo * This);
         HRESULT ( STDMETHODCALLTYPE *get_ProcessId )(
            ICoreWebView2ProcessInfo * This,
             INT32 *value);
         HRESULT ( STDMETHODCALLTYPE *get_Kind )(
            ICoreWebView2ProcessInfo * This,
             COREWEBVIEW2_PROCESS_KIND *kind);
        END_INTERFACE
    } ICoreWebView2ProcessInfoVtbl;
    interface ICoreWebView2ProcessInfo
    {
        CONST_VTBL struct ICoreWebView2ProcessInfoVtbl *lpVtbl;
    };
#define ICoreWebView2ProcessInfo_get_ProcessId(This,value)	\
    ( (This)->lpVtbl -> get_ProcessId(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2SaveAsUIShowingEventArgs = {0x55902952,0x0e0d,0x5aaa,{0xa7,0xd0,0xe8,0x33,0xcd,0xb3,0x4f,0x62}};
    typedef struct ICoreWebView2SaveAsUIShowingEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2SaveAsUIShowingEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2SaveAsUIShowingEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_ContentMimeType )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *put_Cancel )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_Cancel )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_SuppressDefaultDialog )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_SuppressDefaultDialog )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             BOOL *value);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             ICoreWebView2Deferral **value);
         HRESULT ( STDMETHODCALLTYPE *put_SaveAsFilePath )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             LPCWSTR value);
         HRESULT ( STDMETHODCALLTYPE *get_SaveAsFilePath )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *put_AllowReplace )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_AllowReplace )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_Kind )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             COREWEBVIEW2_SAVE_AS_KIND value);
         HRESULT ( STDMETHODCALLTYPE *get_Kind )(
            ICoreWebView2SaveAsUIShowingEventArgs * This,
             COREWEBVIEW2_SAVE_AS_KIND *value);
        END_INTERFACE
    } ICoreWebView2SaveAsUIShowingEventArgsVtbl;
    interface ICoreWebView2SaveAsUIShowingEventArgs
    {
        CONST_VTBL struct ICoreWebView2SaveAsUIShowingEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2SaveAsUIShowingEventArgs_put_Cancel(This,value)	\
    ( (This)->lpVtbl -> put_Cancel(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ScreenCaptureStartingEventArgs = {0x892c03fd,0xaee3,0x5eba,{0xa1,0xfa,0x6f,0xd2,0xf6,0x48,0x4b,0x2b}};
    typedef struct ICoreWebView2ScreenCaptureStartingEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2ScreenCaptureStartingEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2ScreenCaptureStartingEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2ScreenCaptureStartingEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_Cancel )(
            ICoreWebView2ScreenCaptureStartingEventArgs * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_Cancel )(
            ICoreWebView2ScreenCaptureStartingEventArgs * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_Handled )(
            ICoreWebView2ScreenCaptureStartingEventArgs * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_Handled )(
            ICoreWebView2ScreenCaptureStartingEventArgs * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_OriginalSourceFrameInfo )(
            ICoreWebView2ScreenCaptureStartingEventArgs * This,
             ICoreWebView2FrameInfo **value);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2ScreenCaptureStartingEventArgs * This,
             ICoreWebView2Deferral **value);
        END_INTERFACE
    } ICoreWebView2ScreenCaptureStartingEventArgsVtbl;
    interface ICoreWebView2ScreenCaptureStartingEventArgs
    {
        CONST_VTBL struct ICoreWebView2ScreenCaptureStartingEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2ScreenCaptureStartingEventArgs_put_Cancel(This,value)	\
    ( (This)->lpVtbl -> put_Cancel(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2ScriptDialogOpeningEventArgs = {0x7390bb70,0xabe0,0x4843,{0x95,0x29,0xf1,0x43,0xb3,0x1b,0x03,0xd6}};
    typedef struct ICoreWebView2ScriptDialogOpeningEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_Uri )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This,
             LPWSTR *uri);
         HRESULT ( STDMETHODCALLTYPE *get_Kind )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This,
             COREWEBVIEW2_SCRIPT_DIALOG_KIND *kind);
         HRESULT ( STDMETHODCALLTYPE *get_Message )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This,
             LPWSTR *message);
        HRESULT ( STDMETHODCALLTYPE *Accept )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_DefaultText )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This,
             LPWSTR *defaultText);
         HRESULT ( STDMETHODCALLTYPE *get_ResultText )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This,
             LPWSTR *resultText);
         HRESULT ( STDMETHODCALLTYPE *put_ResultText )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This,
             LPCWSTR resultText);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2ScriptDialogOpeningEventArgs * This,
             ICoreWebView2Deferral **deferral);
        END_INTERFACE
    } ICoreWebView2ScriptDialogOpeningEventArgsVtbl;
    interface ICoreWebView2ScriptDialogOpeningEventArgs
    {
        CONST_VTBL struct ICoreWebView2ScriptDialogOpeningEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2ScriptDialogOpeningEventArgs_AddRef(This)	\
    ( (This)->lpVtbl -> AddRef(This) )
#define ICoreWebView2ScriptDialogOpeningEventArgs_get_Kind(This,kind)	\
    ( (This)->lpVtbl -> get_Kind(This,kind) )
#define ICoreWebView2ScriptDialogOpeningEventArgs_get_Message(This,message)	\
    ( (This)->lpVtbl -> get_Message(This,message) )
#define ICoreWebView2ScriptDialogOpeningEventArgs_Accept(This)	\
    ( (This)->lpVtbl -> Accept(This) )
#define ICoreWebView2ScriptDialogOpeningEventArgs_get_DefaultText(This,defaultText)	\
    ( (This)->lpVtbl -> get_DefaultText(This,defaultText) )
#define ICoreWebView2ScriptDialogOpeningEventArgs_put_ResultText(This,resultText)	\
    ( (This)->lpVtbl -> put_ResultText(This,resultText) )
#define ICoreWebView2ScriptDialogOpeningEventArgs_GetDeferral(This,deferral)	\
    ( (This)->lpVtbl -> GetDeferral(This,deferral) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2Settings = {0xe562e4f0,0xd7fa,0x43ac,{0x8d,0x71,0xc0,0x51,0x50,0x49,0x9f,0x00}};

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2Settings9 = {0x0528a73b,0xe92d,0x49f4,{0x92,0x7a,0xe5,0x47,0xdd,0xda,0xa3,0x7d}};
    typedef struct ICoreWebView2Settings9Vtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2Settings9 * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2Settings9 * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2Settings9 * This);
         HRESULT ( STDMETHODCALLTYPE *get_IsScriptEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *isScriptEnabled);
         HRESULT ( STDMETHODCALLTYPE *put_IsScriptEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL isScriptEnabled);
         HRESULT ( STDMETHODCALLTYPE *get_IsWebMessageEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *isWebMessageEnabled);
         HRESULT ( STDMETHODCALLTYPE *put_IsWebMessageEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL isWebMessageEnabled);
         HRESULT ( STDMETHODCALLTYPE *get_AreDefaultScriptDialogsEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *areDefaultScriptDialogsEnabled);
         HRESULT ( STDMETHODCALLTYPE *put_AreDefaultScriptDialogsEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL areDefaultScriptDialogsEnabled);
         HRESULT ( STDMETHODCALLTYPE *get_IsStatusBarEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *isStatusBarEnabled);
         HRESULT ( STDMETHODCALLTYPE *put_IsStatusBarEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL isStatusBarEnabled);
         HRESULT ( STDMETHODCALLTYPE *get_AreDevToolsEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *areDevToolsEnabled);
         HRESULT ( STDMETHODCALLTYPE *put_AreDevToolsEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL areDevToolsEnabled);
         HRESULT ( STDMETHODCALLTYPE *get_AreDefaultContextMenusEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *enabled);
         HRESULT ( STDMETHODCALLTYPE *put_AreDefaultContextMenusEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL enabled);
         HRESULT ( STDMETHODCALLTYPE *get_AreHostObjectsAllowed )(
            ICoreWebView2Settings9 * This,
             BOOL *allowed);
         HRESULT ( STDMETHODCALLTYPE *put_AreHostObjectsAllowed )(
            ICoreWebView2Settings9 * This,
             BOOL allowed);
         HRESULT ( STDMETHODCALLTYPE *get_IsZoomControlEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *enabled);
         HRESULT ( STDMETHODCALLTYPE *put_IsZoomControlEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL enabled);
         HRESULT ( STDMETHODCALLTYPE *get_IsBuiltInErrorPageEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *enabled);
         HRESULT ( STDMETHODCALLTYPE *put_IsBuiltInErrorPageEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL enabled);
         HRESULT ( STDMETHODCALLTYPE *get_UserAgent )(
            ICoreWebView2Settings9 * This,
             LPWSTR *value);
         HRESULT ( STDMETHODCALLTYPE *put_UserAgent )(
            ICoreWebView2Settings9 * This,
             LPCWSTR value);
         HRESULT ( STDMETHODCALLTYPE *get_AreBrowserAcceleratorKeysEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_AreBrowserAcceleratorKeysEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_IsPasswordAutosaveEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_IsPasswordAutosaveEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_IsGeneralAutofillEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_IsGeneralAutofillEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_IsPinchZoomEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_IsPinchZoomEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_IsSwipeNavigationEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_IsSwipeNavigationEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_HiddenPdfToolbarItems )(
            ICoreWebView2Settings9 * This,
             COREWEBVIEW2_PDF_TOOLBAR_ITEMS *value);
         HRESULT ( STDMETHODCALLTYPE *put_HiddenPdfToolbarItems )(
            ICoreWebView2Settings9 * This,
             COREWEBVIEW2_PDF_TOOLBAR_ITEMS value);
         HRESULT ( STDMETHODCALLTYPE *get_IsReputationCheckingRequired )(
            ICoreWebView2Settings9 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_IsReputationCheckingRequired )(
            ICoreWebView2Settings9 * This,
             BOOL value);
         HRESULT ( STDMETHODCALLTYPE *get_IsNonClientRegionSupportEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL *value);
         HRESULT ( STDMETHODCALLTYPE *put_IsNonClientRegionSupportEnabled )(
            ICoreWebView2Settings9 * This,
             BOOL value);
        END_INTERFACE
    } ICoreWebView2Settings9Vtbl;
    interface ICoreWebView2Settings9
    {
        CONST_VTBL struct ICoreWebView2Settings9Vtbl *lpVtbl;
    };
#define ICoreWebView2Settings9_put_IsWebMessageEnabled(This,isWebMessageEnabled)	\
    ( (This)->lpVtbl -> put_IsWebMessageEnabled(This,isWebMessageEnabled) )
#define ICoreWebView2Settings9_put_AreDefaultScriptDialogsEnabled(This,areDefaultScriptDialogsEnabled)	\
    ( (This)->lpVtbl -> put_AreDefaultScriptDialogsEnabled(This,areDefaultScriptDialogsEnabled) )
#define ICoreWebView2Settings9_put_IsStatusBarEnabled(This,isStatusBarEnabled)	\
    ( (This)->lpVtbl -> put_IsStatusBarEnabled(This,isStatusBarEnabled) )
#define ICoreWebView2Settings9_put_AreDevToolsEnabled(This,areDevToolsEnabled)	\
    ( (This)->lpVtbl -> put_AreDevToolsEnabled(This,areDevToolsEnabled) )
#define ICoreWebView2Settings9_put_AreDefaultContextMenusEnabled(This,enabled)	\
    ( (This)->lpVtbl -> put_AreDefaultContextMenusEnabled(This,enabled) )
#define ICoreWebView2Settings9_put_AreHostObjectsAllowed(This,allowed)	\
    ( (This)->lpVtbl -> put_AreHostObjectsAllowed(This,allowed) )
#define ICoreWebView2Settings9_put_IsBuiltInErrorPageEnabled(This,enabled)	\
    ( (This)->lpVtbl -> put_IsBuiltInErrorPageEnabled(This,enabled) )
#define ICoreWebView2Settings9_put_AreBrowserAcceleratorKeysEnabled(This,value)	\
    ( (This)->lpVtbl -> put_AreBrowserAcceleratorKeysEnabled(This,value) )
#define ICoreWebView2Settings9_put_IsPasswordAutosaveEnabled(This,value)	\
    ( (This)->lpVtbl -> put_IsPasswordAutosaveEnabled(This,value) )
#define ICoreWebView2Settings9_put_IsGeneralAutofillEnabled(This,value)	\
    ( (This)->lpVtbl -> put_IsGeneralAutofillEnabled(This,value) )
#define ICoreWebView2Settings9_put_IsSwipeNavigationEnabled(This,value)	\
    ( (This)->lpVtbl -> put_IsSwipeNavigationEnabled(This,value) )
#define ICoreWebView2Settings9_put_IsReputationCheckingRequired(This,value)	\
    ( (This)->lpVtbl -> put_IsReputationCheckingRequired(This,value) )
#define ICoreWebView2Settings9_put_IsNonClientRegionSupportEnabled(This,value)	\
    ( (This)->lpVtbl -> put_IsNonClientRegionSupportEnabled(This,value) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2WebResourceRequest = {0x97055cd4,0x512c,0x4264,{0x8b,0x5f,0xe3,0xf4,0x46,0xce,0xa6,0xa5}};
    typedef struct ICoreWebView2WebResourceRequestVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2WebResourceRequest * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2WebResourceRequest * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2WebResourceRequest * This);
         HRESULT ( STDMETHODCALLTYPE *get_Uri )(
            ICoreWebView2WebResourceRequest * This,
             LPWSTR *uri);
         HRESULT ( STDMETHODCALLTYPE *put_Uri )(
            ICoreWebView2WebResourceRequest * This,
             LPCWSTR uri);
         HRESULT ( STDMETHODCALLTYPE *get_Method )(
            ICoreWebView2WebResourceRequest * This,
             LPWSTR *method);
         HRESULT ( STDMETHODCALLTYPE *put_Method )(
            ICoreWebView2WebResourceRequest * This,
             LPCWSTR method);
         HRESULT ( STDMETHODCALLTYPE *get_Content )(
            ICoreWebView2WebResourceRequest * This,
             IStream **content);
         HRESULT ( STDMETHODCALLTYPE *put_Content )(
            ICoreWebView2WebResourceRequest * This,
             IStream *content);
         HRESULT ( STDMETHODCALLTYPE *get_Headers )(
            ICoreWebView2WebResourceRequest * This,
             ICoreWebView2HttpRequestHeaders **headers);
        END_INTERFACE
    } ICoreWebView2WebResourceRequestVtbl;
    interface ICoreWebView2WebResourceRequest
    {
        CONST_VTBL struct ICoreWebView2WebResourceRequestVtbl *lpVtbl;
    };
#define ICoreWebView2WebResourceRequest_get_Uri(This,uri)	\
    ( (This)->lpVtbl -> get_Uri(This,uri) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2WebResourceRequestedEventArgs = {0x453e667f,0x12c7,0x49d4,{0xbe,0x6d,0xdd,0xbe,0x79,0x56,0xf5,0x7a}};
    typedef struct ICoreWebView2WebResourceRequestedEventArgsVtbl
    {
        BEGIN_INTERFACE
        HRESULT ( STDMETHODCALLTYPE *QueryInterface )(
            ICoreWebView2WebResourceRequestedEventArgs * This,
             REFIID riid,
            _COM_Outptr_  void **ppvObject);
        ULONG ( STDMETHODCALLTYPE *AddRef )(
            ICoreWebView2WebResourceRequestedEventArgs * This);
        ULONG ( STDMETHODCALLTYPE *Release )(
            ICoreWebView2WebResourceRequestedEventArgs * This);
         HRESULT ( STDMETHODCALLTYPE *get_Request )(
            ICoreWebView2WebResourceRequestedEventArgs * This,
             ICoreWebView2WebResourceRequest **request);
         HRESULT ( STDMETHODCALLTYPE *get_Response )(
            ICoreWebView2WebResourceRequestedEventArgs * This,
             ICoreWebView2WebResourceResponse **response);
         HRESULT ( STDMETHODCALLTYPE *put_Response )(
            ICoreWebView2WebResourceRequestedEventArgs * This,
             ICoreWebView2WebResourceResponse *response);
        HRESULT ( STDMETHODCALLTYPE *GetDeferral )(
            ICoreWebView2WebResourceRequestedEventArgs * This,
             ICoreWebView2Deferral **deferral);
         HRESULT ( STDMETHODCALLTYPE *get_ResourceContext )(
            ICoreWebView2WebResourceRequestedEventArgs * This,
             COREWEBVIEW2_WEB_RESOURCE_CONTEXT *context);
        END_INTERFACE
    } ICoreWebView2WebResourceRequestedEventArgsVtbl;
    interface ICoreWebView2WebResourceRequestedEventArgs
    {
        CONST_VTBL struct ICoreWebView2WebResourceRequestedEventArgsVtbl *lpVtbl;
    };
#define ICoreWebView2WebResourceRequestedEventArgs_get_Request(This,request)	\
    ( (This)->lpVtbl -> get_Request(This,request) )
#define ICoreWebView2WebResourceRequestedEventArgs_put_Response(This,response)	\
    ( (This)->lpVtbl -> put_Response(This,response) )

EXTERN_C __declspec(selectany) const IID IID_ICoreWebView2WebResourceResponse = {0xaafcc94f,0xfa27,0x48fd,{0x97,0xdf,0x83,0x0e,0xf7,0x5a,0xae,0xc9}};

STDAPI CreateCoreWebView2EnvironmentWithOptions(PCWSTR browserExecutableFolder, PCWSTR userDataFolder, ICoreWebView2EnvironmentOptions* environmentOptions, ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler* environmentCreatedHandler);
STDAPI GetAvailableCoreWebView2BrowserVersionString(PCWSTR browserExecutableFolder, LPWSTR* versionInfo);
