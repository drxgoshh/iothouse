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

void test_sanitize_keeps_good_readings() {
  Reading r = full();
  SanitizeResult res = sanitize(r);
  TEST_ASSERT_FALSE(res.pressureBad);
  TEST_ASSERT_EQUAL_FLOAT(101325.0f, r.pressure_pa);
  TEST_ASSERT_EQUAL_FLOAT(21.5f, r.temp_c);
  TEST_ASSERT_EQUAL_FLOAT(40.0f, r.humidity);
}
void test_sanitize_drops_garbage_pressure_and_flags_the_sensor() {
  Reading r = full();
  r.pressure_pa = 185135.0f;  // what a failed I2C read returned on the bench
  SanitizeResult res = sanitize(r);
  TEST_ASSERT_TRUE(res.pressureBad);
  TEST_ASSERT_TRUE(std::isnan(r.pressure_pa));
  r = full();
  r.pressure_pa = 29999.0f;
  TEST_ASSERT_TRUE(sanitize(r).pressureBad);
}
void test_sanitize_missing_pressure_is_not_bad() {
  Reading r = full();
  r.pressure_pa = NAN;
  TEST_ASSERT_FALSE(sanitize(r).pressureBad);
}
void test_sanitize_drops_out_of_range_temperature_and_humidity() {
  Reading r = full();
  r.temp_c = 90.0f;
  r.humidity = 101.0f;
  sanitize(r);
  TEST_ASSERT_TRUE(std::isnan(r.temp_c));
  TEST_ASSERT_TRUE(std::isnan(r.humidity));
}
void test_sanitize_treats_all_zero_dht_frame_as_failed_read() {
  Reading r = full();
  r.temp_c = 0.0f;
  r.humidity = 0.0f;  // a DHT11 cannot measure 0 %RH: this is an empty frame that passed the checksum
  sanitize(r);
  TEST_ASSERT_TRUE(std::isnan(r.temp_c));
  TEST_ASSERT_TRUE(std::isnan(r.humidity));
}
void test_sanitize_keeps_real_zero_degrees_with_real_humidity() {
  Reading r = full();
  r.temp_c = 0.0f;
  r.humidity = 55.0f;
  sanitize(r);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.temp_c);
}

void test_median_ignores_a_burst_of_zero_samples() {
  int v[15] = {190, 0, 191, 189, 0, 192, 190, 0, 188, 191, 190, 0, 189, 190, 192};  // 4 glitched samples
  TEST_ASSERT_EQUAL(190, medianOf(v, 15));
}
void test_median_of_clean_samples_is_the_middle_value() {
  int v[5] = {5, 1, 3, 2, 4};
  TEST_ASSERT_EQUAL(3, medianOf(v, 5));
}
void test_median_of_one_sample_is_that_sample_and_of_none_is_zero() {
  int one[1] = {42};
  TEST_ASSERT_EQUAL(42, medianOf(one, 1));
  TEST_ASSERT_EQUAL(0, medianOf(nullptr, 0));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_all_fields_present);
  RUN_TEST(test_failed_dht_fields_are_omitted);
  RUN_TEST(test_warming_flag_is_serialized);
  RUN_TEST(test_small_buffer_returns_zero);
  RUN_TEST(test_warmup_boundary);
  RUN_TEST(test_median_ignores_a_burst_of_zero_samples);
  RUN_TEST(test_median_of_clean_samples_is_the_middle_value);
  RUN_TEST(test_median_of_one_sample_is_that_sample_and_of_none_is_zero);
  RUN_TEST(test_sanitize_keeps_good_readings);
  RUN_TEST(test_sanitize_drops_garbage_pressure_and_flags_the_sensor);
  RUN_TEST(test_sanitize_missing_pressure_is_not_bad);
  RUN_TEST(test_sanitize_drops_out_of_range_temperature_and_humidity);
  RUN_TEST(test_sanitize_treats_all_zero_dht_frame_as_failed_read);
  RUN_TEST(test_sanitize_keeps_real_zero_degrees_with_real_humidity);
  return UNITY_END();
}
