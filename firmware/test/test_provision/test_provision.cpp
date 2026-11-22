#include <unity.h>
#include <cstring>
#include "provision_logic.h"

void setUp() {}
void tearDown() {}

void test_credentials_accept_wpa_password() {
  TEST_ASSERT_TRUE(credentialsValid("HomeNet", "correct horse"));
}
void test_credentials_accept_open_network() {
  TEST_ASSERT_TRUE(credentialsValid("CafeGuest", ""));
}
void test_credentials_reject_empty_or_long_ssid() {
  TEST_ASSERT_FALSE(credentialsValid("", "password1"));
  TEST_ASSERT_FALSE(credentialsValid("123456789012345678901234567890123", "password1"));  // 33 bytes
  TEST_ASSERT_TRUE(credentialsValid("12345678901234567890123456789012", "password1"));    // 32 bytes
}
void test_credentials_reject_short_or_long_password() {
  TEST_ASSERT_FALSE(credentialsValid("HomeNet", "short"));  // 5 chars, WPA needs 8..63
  TEST_ASSERT_FALSE(credentialsValid("HomeNet",
      "0123456789012345678901234567890123456789012345678901234567890123"));  // 64 chars
}

void test_escape_html_special_characters() {
  char out[64];
  size_t n = htmlEscape("<a href=\"x\">&'", out, sizeof out);
  TEST_ASSERT_EQUAL_STRING("&lt;a href=&quot;x&quot;&gt;&amp;&#39;", out);
  TEST_ASSERT_EQUAL(strlen(out), n);
}
void test_escape_html_small_buffer_returns_zero() {
  char out[4];
  TEST_ASSERT_EQUAL(0, htmlEscape("<<<<", out, sizeof out));
}

void test_no_saved_network_opens_portal_at_once() {
  TEST_ASSERT_EQUAL(WifiAction::OpenPortal, decideWifi(false, false, 0));
}
void test_saved_network_waits_then_opens_portal_after_timeout() {
  TEST_ASSERT_EQUAL(WifiAction::Wait, decideWifi(true, false, CONNECT_TIMEOUT_MS - 1));
  TEST_ASSERT_EQUAL(WifiAction::OpenPortal, decideWifi(true, false, CONNECT_TIMEOUT_MS));
}
void test_connected_never_opens_portal() {
  TEST_ASSERT_EQUAL(WifiAction::Connected, decideWifi(true, true, 999999));
}

void test_retry_saved_network_every_minute_while_portal_open() {
  TEST_ASSERT_FALSE(shouldRetrySaved(true, RETRY_SAVED_MS - 1));
  TEST_ASSERT_TRUE(shouldRetrySaved(true, RETRY_SAVED_MS));
  TEST_ASSERT_FALSE(shouldRetrySaved(false, RETRY_SAVED_MS * 5));  // nothing saved: nothing to retry
}

void test_ap_name_uses_last_two_mac_bytes() {
  char out[24];
  apName(0x1cc3abfa2420ULL, out, sizeof out);
  TEST_ASSERT_EQUAL_STRING("IoTHouse-2420", out);
}

void test_efuse_mac_is_reversed_into_display_order() {
  // ESP.getEfuseMac() packs 1c:c3:ab:fa:24:20 with the first byte in the lowest bits.
  TEST_ASSERT_TRUE(0x1cc3abfa2420ULL == macFromEfuse(0x2024faabc31cULL));
}
void test_ap_name_from_efuse_mac_uses_the_end_of_the_address() {
  char out[24];
  apName(macFromEfuse(0x2024faabc31cULL), out, sizeof out);
  TEST_ASSERT_EQUAL_STRING("IoTHouse-2420", out);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_credentials_accept_wpa_password);
  RUN_TEST(test_credentials_accept_open_network);
  RUN_TEST(test_credentials_reject_empty_or_long_ssid);
  RUN_TEST(test_credentials_reject_short_or_long_password);
  RUN_TEST(test_escape_html_special_characters);
  RUN_TEST(test_escape_html_small_buffer_returns_zero);
  RUN_TEST(test_no_saved_network_opens_portal_at_once);
  RUN_TEST(test_saved_network_waits_then_opens_portal_after_timeout);
  RUN_TEST(test_connected_never_opens_portal);
  RUN_TEST(test_retry_saved_network_every_minute_while_portal_open);
  RUN_TEST(test_ap_name_uses_last_two_mac_bytes);
  RUN_TEST(test_efuse_mac_is_reversed_into_display_order);
  RUN_TEST(test_ap_name_from_efuse_mac_uses_the_end_of_the_address);
  return UNITY_END();
}
