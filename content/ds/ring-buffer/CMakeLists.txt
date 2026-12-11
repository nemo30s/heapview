add_library(hv_ring_buffer examples/calls.cpp)
# Includes are repository-relative, such as "content/ds/ring-buffer/impl.hpp".
target_include_directories(hv_ring_buffer PUBLIC "${PROJECT_SOURCE_DIR}")
target_link_libraries(hv_ring_buffer PUBLIC hv::trace hv::calls)

if(BUILD_TESTING AND NOT EMSCRIPTEN)
    add_executable(hv_ring_buffer_tests tests/ring_buffer_test.cpp)
    target_link_libraries(hv_ring_buffer_tests PRIVATE hv_ring_buffer Catch2::Catch2WithMain)
    # The snapshot test finds its file through a repository-relative source path.
    catch_discover_tests(hv_ring_buffer_tests WORKING_DIRECTORY "${PROJECT_SOURCE_DIR}")
endif()
