#pragma once
#include <functional>
bool schedule_recurrent_function_us(const std::function<bool(void)>& fn, uint32_t repeat_us, const std::function<bool(void)>& alarm = nullptr);
