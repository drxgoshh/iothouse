#include <unity.h>
#include <cstring>
#include "payload.h"

void setUp() {}
void tearDown() {}

static Reading full() { return {21.5f, 40.0f, 101325.0f, 1800, 4095, false}; }

void test_all_fields_present() {
  char buf[256];
  size_t n = buildPayload(full(), buf, sizeof buf);
  TEST_ASSERT_EQUAL_STRING(
      "{\"temp_c\":21.5,\"humidity\":40.0,\"pressure_pa\":101325.0,"
      "\"air_raw\":1800,\"rain_raw\":4095,\"air_warming\":false}", buf);
  TEST_ASSERT_EQUAL(strlen(buf), n);
}

void test_failed_dht_fields_are_omitted() {
  Reading r = full();
  r.temp_c = NAN;
  r.humidity = NAN;
  char buf[256];
  buildPayload(r, buf, sizeof buf);
  TEST_ASSERT_EQUAL_STRING(
      "{\"pressure_pa\":101325.0,\"air_raw\":1800,\"rain_raw\":4095,\"air_warming\":false}", buf);
}

void test_warming_flag_is_serialized() {
  Reading r = full();
  r.air_warming = true;
  char buf[256];
  buildPayload(r, buf, sizeof buf);
  TEST_ASSERT_NOT_NULL(strstr(buf, "\"air_warming\":true"));
}

void test_small_buffer_returns_zero() {
  char buf[10];
  TEST_ASSERT_EQUAL(0, buildPayload(full(), buf, sizeof buf));
}

void test_warmup_boundary() {
  TEST_ASSERT_TRUE(isAirWarming(59999));
  TEST_ASSERT_FALSE(isAirWarming(60000));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_all_fields_present);
  RUN_TEST(test_failed_dht_fields_are_omitted);
  RUN_TEST(test_warming_flag_is_serialized);
  RUN_TEST(test_small_buffer_returns_zero);
  RUN_TEST(test_warmup_boundary);
  return UNITY_END();
}
